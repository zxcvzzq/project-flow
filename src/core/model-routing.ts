import { createHash } from 'node:crypto';
import { isSuccessfulAgentRun } from './agent-runs.ts';
import type { AgentRunEntry } from './agent-runs.ts';
import type { ModelsConfig } from './models.ts';

export const HISTORY_DAYS = 30;
export const HISTORY_TASK_LIMIT = 5;
const BASELINE_STEP = 2;
const WINDOW_MS = HISTORY_DAYS * 24 * 60 * 60 * 1000;
const EXPLORATION_SHARE = 0.15;
const SCORE_INTERVAL = 4;

export type ReviewScore = -4 | 0 | 4;
export type RoutingStrategy = 'ranked' | 'weighted';

interface RoutingScope {
  role: string;
  profile: string;
  taskId: string;
}

export interface RoutingIdentity {
  agent: string;
  modelName: string;
  /** null means the adapter uses its configured or provider default. */
  reasoning: string | null;
}

export interface ModelRoutingSample {
  runId: string;
  taskId: string;
  at: string;
  execution: -1 | 1;
  review: ReviewScore;
}

export interface ModelRoutingScore extends RoutingIdentity {
  /** Local model alias in the profile. */
  model: string;
  baseline: number;
  executionScore: number;
  reviewScore: number;
  score: number;
  samples: ModelRoutingSample[];
  /** Long-run share of first-choice selections, as a fraction from 0 to 1. */
  chance?: number;
}

export function modelIdentity(config: Pick<ModelsConfig, 'models' | 'executors'>, modelId: string): RoutingIdentity {
  const entry = config.models[modelId]!;
  const agent = config.executors[entry.executor]!.agent ?? entry.executor;
  return { agent, modelName: entry.model, reasoning: entry.effort ?? null };
}

function identityKey({ agent, modelName, reasoning }: RoutingIdentity): string {
  return JSON.stringify([agent, modelName, reasoning]);
}

function recordIdentityKey(record: AgentRunEntry): string | undefined {
  if (record.modelName === undefined) return undefined;
  return identityKey({
    agent: record.agent ?? record.executor,
    modelName: record.modelName,
    reasoning: record.effort ?? null,
  });
}

export function rankModelCandidates(
  candidates: readonly string[],
  config: Pick<ModelsConfig, 'models' | 'executors'>,
  scope: RoutingScope,
  records: readonly AgentRunEntry[],
  reviewScoreFor: (record: AgentRunEntry) => ReviewScore,
  now: number,
  strategy: RoutingStrategy,
): ModelRoutingScore[] {
  const configuredKeys = new Set<string>();
  const configured = candidates.flatMap((model) => {
    const identity = modelIdentity(config, model);
    const key = identityKey(identity);
    if (strategy === 'weighted' && configuredKeys.has(key)) return [];
    configuredKeys.add(key);
    return [{ model, identity, key }];
  });
  const recent = records
    .map((record, index) => ({ record, index, time: Date.parse(record.at), key: recordIdentityKey(record) }))
    .filter(({ record, time, key }) => {
      if (key === undefined || !configuredKeys.has(key)) return false;
      if (record.role !== scope.role || record.profile !== scope.profile || record.taskId === scope.taskId) return false;
      if (time < now - WINDOW_MS || !(time <= now)) return false;
      return isSuccessfulAgentRun(record) || (record.exitCode !== 0 && record.failure === 'other');
    })
    .sort((a, b) => b.time - a.time || b.index - a.index);

  const samplesByIdentity = new Map<string, Map<string, ModelRoutingSample>>();
  for (const { record, key } of recent) {
    let samples = samplesByIdentity.get(key!);
    if (samples === undefined) {
      samples = new Map();
      samplesByIdentity.set(key!, samples);
    }
    if (samples.size === HISTORY_TASK_LIMIT || samples.has(record.taskId)) continue;
    const successful = isSuccessfulAgentRun(record);
    samples.set(record.taskId, {
      runId: record.runId,
      taskId: record.taskId,
      at: record.at,
      execution: successful ? 1 : -1,
      review: successful ? reviewScoreFor(record) : 0,
    });
  }

  const ranked = configured.map(({ model, identity, key }, index) => {
    const baseline = index === 0 ? 0 : -index * BASELINE_STEP;
    const samples = [...(samplesByIdentity.get(key)?.values() ?? [])];
    const executionScore = samples.reduce((sum, item) => sum + item.execution, 0);
    const reviewScore = samples.reduce((sum, item) => sum + item.review, 0);
    return { model, ...identity, baseline, executionScore, reviewScore, score: baseline + executionScore + reviewScore, samples };
  }).sort((a, b) => b.score - a.score || b.baseline - a.baseline);

  return strategy === 'weighted' ? orderWeightedCandidates(ranked, scope) : ranked;
}

function orderWeightedCandidates(ranked: ModelRoutingScore[], scope: RoutingScope): ModelRoutingScore[] {
  const highestScore = ranked[0]!.score;
  const weights = ranked.map(({ score }) => 2 ** ((score - highestScore) / SCORE_INTERVAL));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const eligible = ranked.map((candidate, index) => ({
    ...candidate,
    chance: (1 - EXPLORATION_SHARE) * (weights[index]! / total) + EXPLORATION_SHARE / ranked.length,
  }));

  // Six hash bytes give an exactly representable fraction in [0, 1).
  const draw = createHash('sha256')
    .update(JSON.stringify([scope.role, scope.profile, scope.taskId]))
    .digest()
    .readUIntBE(0, 6) / 2 ** 48;
  let cumulative = 0;
  const primaryIndex = eligible.findIndex(({ chance }) => {
    cumulative += chance;
    return draw < cumulative;
  });
  // The last share also covers any fractional rounding gap.
  const [primary] = eligible.splice(primaryIndex, 1);
  return [primary!, ...eligible];
}

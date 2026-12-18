import { rehearseDisposableArchiveRestore,previewDisposableArchive } from '../../../../src/core/archive-restore.ts';
const {binding}=rehearseDisposableArchiveRestore();
const current={candidateRef:binding.targetRef,sourceHead:binding.sourceHead,targetCommit:binding.targetCommit,inventorySha256:binding.inventorySha256,archiveManifestSha256:binding.manifestSha256,merged:true,inUse:false,dirty:false,archiveRecoverable:true};
const review={state:'synthetic-review',targetRef:binding.targetRef,targetCommit:binding.targetCommit,manifestSha256:binding.manifestSha256,expiresAt:'2026-04-04T02:00:00.000Z'};
const now='2026-04-04T01:00:00.000Z';
console.log(JSON.stringify({binding,nominal:previewDisposableArchive(binding,current,review,now),stale:previewDisposableArchive(binding,{...current,sourceHead:null},review,now),draft:previewDisposableArchive(binding,current,{...review,state:'draft'},now)},null,2));

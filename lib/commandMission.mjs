export const states = Object.freeze(["draft","queued","running","review","correction","validated","completed","blocked"]);
export function transition(mission,event) {
  if (!mission || !states.includes(mission.status)) throw new Error("Invalid mission");
  const next = {...mission};
  switch(event.type) {
    case "queue":
      if(mission.status!=="draft" || !mission.objective?.trim() || !mission.criteria?.length || mission.additionalBudget!==0) throw new Error("Invalid mission contract");
      next.status="queued"; break;
    case "claim":
      if(!["queued","correction"].includes(mission.status) || !event.provider || !event.worker) throw new Error("Invalid claim");
      next.executor=event.provider; next.worker=event.worker; next.status="running"; break;
    case "submit":
      if(mission.status!=="running" || event.worker!==mission.worker || !event.artifact) throw new Error("Invalid submission");
      next.artifact=event.artifact; next.review=null; next.status="review"; break;
    case "review":
      if(mission.status!=="review" || !event.provider || event.provider===mission.executor || event.artifact!==mission.artifact || !event.evidence?.length || typeof event.conformity!=="boolean" || typeof event.quality!=="boolean") throw new Error("Independent evidenced review required");
      next.review={provider:event.provider,evidence:event.evidence,conformity:event.conformity,quality:event.quality};
      next.status=event.conformity&&event.quality?"validated":"correction"; break;
    case "complete":
      if(mission.status!=="validated" || !event.proof || !mission.review?.conformity || !mission.review?.quality) throw new Error("Completion proof required");
      next.proof=event.proof; next.status="completed"; break;
    case "block":
      if(mission.status==="completed" || !event.reason) throw new Error("Invalid block");
      next.blockedFrom=mission.status; next.reason=event.reason; next.status="blocked"; break;
    default: throw new Error("Unknown event");
  }
  return next;
}

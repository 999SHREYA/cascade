export const QUEUES = {
  activity: "activity-events",
} as const;

export const REALTIME_EVENTS = {
  connected: "connected",
  orgJoined: "org.joined",
  issueChanged: "issue.changed",
  commentCreated: "comment.created",
  reviewChanged: "review.changed",
  adrChanged: "adr.changed",
} as const;

export type ActivityJob =
  | {
      kind: "issue-event";
      orgId: string;
      entityId: string;
      message: string;
    }
  | {
      kind: "comment-event";
      orgId: string;
      entityId: string;
      message: string;
    }
  | {
      kind: "review-event";
      orgId: string;
      entityId: string;
      message: string;
    }
  | {
      kind: "adr-event";
      orgId: string;
      entityId: string;
      message: string;
    };

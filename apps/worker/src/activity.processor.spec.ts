import { processActivityJob } from "./activity.processor";
import type { ActivityJob } from "@cascade/shared";

describe("processActivityJob", () => {
  it("returns a structured activity record", async () => {
    const data: ActivityJob = {
      kind: "issue-event",
      orgId: "org_1",
      entityId: "issue_1",
      message: "Issue created",
    };
    const result = await processActivityJob({
      name: data.kind,
      data,
    } as never);

    expect(result.kind).toBe("issue-event");
    expect(result.payload).toEqual(data);
    expect(result.processedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

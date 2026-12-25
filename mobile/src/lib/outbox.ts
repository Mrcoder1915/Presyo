// Reports made without signal wait here until they can be sent.
import type { ReportInput, SubmitResult } from './types';

/** Errors the server will repeat no matter how often we retry. */
const PERMANENT = /out of range|too old|not allowed|unknown (town|market|commodity)|invalid photo|limit reached/i;
export const isPermanent = (error: unknown) => PERMANENT.test(error instanceof Error ? error.message : String(error));

export type Outcome = { remaining: ReportInput[]; sent: number; rejected: number };

export async function flush(queue: ReportInput[], send: (r: ReportInput) => Promise<SubmitResult>): Promise<Outcome> {
  let sent = 0;
  let rejected = 0;
  for (let i = 0; i < queue.length; i++) {
    try {
      await send(queue[i]);
      sent++;
    } catch (error) {
      if (!isPermanent(error)) return { remaining: queue.slice(i), sent, rejected }; // still offline
      rejected++;
    }
  }
  return { remaining: [], sent, rejected };
}

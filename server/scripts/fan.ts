import type { BallMessage, MatchEvent } from '@krikbuzz/shared';
import { WebSocket } from 'ws';

/** A test fan. It remembers everything it received, also across connections to different servers. */
export class Fan {
  readonly balls: BallMessage[] = [];
  readonly chats: string[] = [];
  readonly delays: number[] = [];
  private ws: WebSocket | undefined;

  /** `since` is the last ball this fan already has. */
  constructor(private readonly since: number) {}

  get lastSeq() {
    return this.balls.at(-1)?.seq ?? this.since;
  }

  async connect(baseUrl: string) {
    const ws = new WebSocket(`${baseUrl.replace(/^http/, 'ws')}/ws?matchId=demo&since=${this.lastSeq}`);
    this.ws = ws;
    let connectedAt = Infinity;
    ws.on('message', (data) => {
      const event = JSON.parse(String(data)) as MatchEvent;
      if (event.type === 'chat') this.chats.push(event.text);
      if (event.type !== 'ball') return;
      this.balls.push(event);
      const bowledAt = Date.parse(event.ts);
      // Replayed balls are old on purpose, so only live ones count towards the delay.
      if (bowledAt > connectedAt) this.delays.push(Date.now() - bowledAt);
    });
    await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject));
    connectedAt = Date.now();
    // Without a listener, a server that crashes later would crash this script too.
    ws.on('error', () => {});
  }

  /** Cuts the connection without a goodbye, like a phone losing signal. */
  drop() {
    this.ws?.terminate();
  }

  /** True if every ball after `since` arrived exactly once and in order. */
  hasEveryBallUpTo(target: number) {
    const seqs = this.balls.map((ball) => ball.seq).filter((seq) => seq <= target);
    return seqs.length === target - this.since && seqs.every((seq, i) => seq === this.since + 1 + i);
  }
}

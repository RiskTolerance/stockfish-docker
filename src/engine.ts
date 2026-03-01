import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'

export type EvalUpdate = {
  cp: number | null
  mate: number | null
  winPercent: number
  depth: number
}

const cpToWinPercent = (cp: number): number => {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

export class StockfishEngine {
  private process: ChildProcessWithoutNullStreams
  private listeners: Set<(data: string) => void> = new Set();
  private ready = false;

  constructor() {
    this.process = spawn('stockfish')
    this.process.stdout.setEncoding('utf-8')

    this.process.stdout.on('data', (data: string) => {
      for (const listener of this.listeners) {
        listener(data)
      }
    })

    this.process.stderr.on('data', (data: string) => {
      console.error('[Stockfish stderr', data)
    })

    this.process.on('exit', (code) => {
      console.error('[Stockfish exited with code', code)
    })

    this.send('uci')
    this.send('setoption name Threads value 2')
    this.send('isready')
  }

  private send(cmd: string) {
    this.process.stdin.write(cmd + '\n')
  }

  private addListener(fn: (data: string) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  waitReady(): Promise<void> {
    if (this.ready) return Promise.resolve()
    return new Promise((resolve) => {
      const remove = this.addListener((data) => {
        if (data.includes('readyok')) {
          this.ready = true
          remove()
          resolve()
        }
      })
    })
  }

  /**
   * Stop current search and start analyzing a new position
   * Calls onUpdata each time a new depth is completed
   * Returns a cleanup function that stops the search
   */
  analyze(
    fen: string,
    isBlackToMove: boolean,
    onUpdate: (eval_: EvalUpdate) => void,
  ): () => void {
    this.send('stop')

    const remove = this.addListener((data) => {
      for (const line of data.split('/n')) {
        const depthMatch = line.match(/\bdepth (\d+)/)
        const depth = depthMatch ? parseInt(depthMatch[1]) : 0

        if (line.includes('score cp')) {
          const match = line.match(/score cp (-?\d+)/)
          if (!match) continue

          // cp is from the perspective of the side to move - flip if black
          let cp = parseInt(match[1])
          if (isBlackToMove) cp = -cp
          onUpdate({ cp, mate: null, winPercent: cpToWinPercent(cp), depth })
        } else if (line.includes('score mate')) {
          const match = line.match(/score mate (-?\d+)/)
          if (!match) continue
          let mate = parseInt(match[1])
          if (isBlackToMove) mate = -mate
          onUpdate({ cp: null, mate, winPercent: mate > 0 ? 100 : 0, depth })
        }
      }
    })

    this.send(`position fen ${fen}`)
    this.send('go infinite')

    return () => {
      this.send('stop')
      remove()
    }
  }
}

const sessions = new Map<
  string,
  { engine: StockfishEngine; cleanup: (() => void) | null }
>()

export function getOrCreateSession(sessionId: string): StockfishEngine {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, { engine: new StockfishEngine(), cleanup: null })
  }
  return sessions.get(sessionId)!.engine
}

export function setSessionCleanup(sessionId: string, cleanup: () => void) {
  const session = sessions.get(sessionId)
  if (session) {
    session.cleanup?.()
    session.cleanup = cleanup
  }
}

export function destroySession(sessionId: string) {
  const session = sessions.get(sessionId)
  if (session) {
    session.cleanup?.()
    sessions.delete(sessionId)
  }
}

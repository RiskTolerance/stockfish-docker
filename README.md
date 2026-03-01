# stockfish-api

WebSocket API for real-time chess position evaluation using Stockfish.

## Running

```bash
docker build -t stockfish-api .
docker run -d -p 3000:3000 --cpus=2 --memory=512m --restart=unless-stopped stockfish-api
```

## WebSocket API

Connect to `ws://localhost:3000/ws/:sessionId`

Each game should have its own unique `sessionId`. The session persists a dedicated Stockfish process for the duration of the WebSocket connection.

### Sending a position

Send a JSON message whenever a move is played:

```json
{
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "blackToMove": true
}
```

### Receiving updates

The server streams evaluation updates as depth increases:

```json
{
  "cp": 34,
  "mate": null,
  "winPercent": 54.8,
  "depth": 18
}
```

- `winPercent` is always from **white's perspective** (0-100)
- `cp` is centipawns (also from white's perspective)
- `mate` is set when Stockfish finds forced mate (positive = white wins, negative = black wins)
- A new position message cancels the previous search immediately

### Example client (browser)

```js
const ws = new WebSocket('ws://localhost:3000/ws/game-123');

ws.onmessage = (event) => {
	const { winPercent, depth, mate } = JSON.parse(event.data);
	updateWinBar(winPercent); // your UI function
};

// Call this on every move
function onMove(fen, blackToMove) {
  ws.send(JSON.stringify({ fen, blackToMove }));
}
```

## Notes

- One Stockfish process per session (per connected game)
- The process is killed when the WebSocket closes
- CPU limit is set to 2 cores in run command — adjust to taste
- `setoption name Threads value 2` in `engine.ts` should match your CPU limit

# AI prompt log

## Final integration and testing
- Simplify the controls, move gestures next to the guide, and prevent Roman numerals from overlapping.
- Redesign the desktop and phone interface. Make the matchsticks longer, with darker wood grain and slightly irregular rounded heads.
- Refactor the game for readability while keeping its behavior and appearance.
- Check the course requirements and test desktop and mobile layouts. Fix empty or unreadable recordings and fit the board on landscape phones. Run the tests again.
- Prepare a clean build for the school server and a submission archive.

## Final visual design
- Make the board, categories, Slovak guide, and replay easy to use on computers, tablets, and phones. Take inspiration from the warm Chess.com Brown palette and the defined silhouettes of its Neo pieces. Redesign the matchsticks. Use an 8 × 8 board in replay videos, and keep the board framing and match scale fixed across puzzle categories while fitting the widest puzzle on phones.

## Player instructions and printing
- Add a Slovak **Návod** covering mouse controls, keyboard controls, and phone gestures. Print only the instructions.
- Remove the duplicated instructions below the board and keep all control instructions in **Návod**. 

## Attempt video
- Record each attempt from the first move until it is solved, reset, or replaced. Include the player's pickup, drag path, and rotation. After solving, show a watch button next to the next-puzzle button and let the player download the video.
- Add regression tests for the video export, saved attempt recordings, and the player's navigation, hint, and solution controls.


## Regression tests
- Cover the new behavior with regression tests. Verify mouse and touch dragging, preview snapping, valid and cancelled drops, every rotation shortcut and its repeat behavior, placement guides, both head directions, single-match occupancy, and crossing matches. Verify that both X layouts and all newly identified solutions are accepted, and that invalid layouts are rejected.


## Alternative puzzle solutions
- Accept a correctly formed X centered at either match’s starting location. Audit the rest of the puzzle catalog for valid layouts that the game currently rejects, and add every verified solution that satisfies the puzzle’s prompt and move constraints.


## Drag and drop, rotation, and placement guides
- Let players drag any match with a mouse or finger. Keep the match in its original slot while a translucent preview follows the pointer. While dragging, each separate press of Shift rotates the preview 90° clockwise. Left Arrow or A rotates it 45° counterclockwise. Right Arrow, D, or Space rotates it 45° clockwise. Holding any 45° rotation key repeats the turn.
- Show dotted star guides at free positions while dragging. Include all seven segments of each Arabic digit and additional positions for Roman numeral and logic puzzles. Each position accepts either head direction and holds one match. Matches may cross at the same center when their axes differ. Snap the preview to the nearest free position with a compatible angle.
- On a valid drop, animate the match from its original slot to the target, then commit the move. Keep the original layout when the player drops outside a valid position or cancels the drag. Explain the controls and placement guides in Slovak in the player instructions.


## Game core and PWA

English translations of the original prompts:

- Clone the repository, read the assignment, make a step-by-step plan for implementing `codex/game-core-pwa`, and start implementing it.
- Continue for now. Implement a step, commit it, and then move on.
- Keep developing using your own judgment for now. Use agents as you see fit.
- Push the commits and write clear documentation that both I and another AI model can read from scratch. Is the feature set for our branch complete?
- Write the documentation and all code comments in English.

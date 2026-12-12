# SpickiPuzzles

This is the final WEBTE1 project for the winter semester of 2026/2027. Two developers are building the “Zápalkové hlavolamy” PWA with React, TypeScript, and Vite. Write the player interface, puzzles, and player instructions in Slovak. Write developer documentation and code comments in English.

## Course requirements

1. Make a responsive game for desktops, phones, and tablets. Scale all graphics, including the board, with the interface. The game must run as a PWA. Check Chrome and Firefox, W3C compliance, and HTML5 and CSS3 validation.
2. Give each match a rounded head. Players can drag matches with a mouse or finger and rotate them. Two matches can cross and overlap, as in a plus sign. At least one puzzle must demonstrate both rotation and overlap.
3. Offer three categories with at least five distinct puzzles in each. The categories are numeric equations and inequalities, Roman numeral equations and inequalities, and other logic puzzles. Include at least 15 puzzles in total.
4. Store the catalog in JSON. Each puzzle must specify its category, prompt, starting layout, hint, and accepted solutions. At least one puzzle must have multiple solutions. Adding a catalog entry must add a playable puzzle without changes to the game code.
5. Present puzzles in random order within the selected category. Preserve progress between browser sessions and restore the active puzzle and layout. Let the player play all remaining puzzles in a category before repeating any. Track categories independently.
6. Provide a hint, a solution preview, and a reset to the original layout. Show a success message when the player reaches any accepted solution. On a phone, a left tilt displays the solution and two short shakes reset the puzzle. Provide buttons for the same actions.
7. Let the player create a video of the attempt. Generate the video on demand from accepted moves, including those made before a reload. The player can watch and download the file. Keep solution viewing separate. Showing solutions as videos is optional.
8. Provide a clear interface with the game title and a favicon. Include a game description and instructions that cover controls and phone gestures. The print view shows the instructions without the board or menu.

## 2D board and match movement

The project team added these requirements.

- Display the active puzzle on a responsive 2D board. Keep the whole board and all matches visible during play.
- While the player drags a match by mouse or touch, a translucent preview follows the pointer. The match stays in its original slot. The preview shows the proposed position and angle. Snap to the closest valid free slot with a suitable angle.
- Each press of Shift rotates the selected match preview 90° clockwise. Left Arrow or A rotates 45° counterclockwise. Right Arrow, D, or Space rotates 45° clockwise. Holding a 45° rotation key repeats the turn.
- Mark free positions while dragging, including all seven segments of each Arabic digit and the alternative positions in Roman numeral and logic puzzles. A position accepts both head directions and holds one match. Positions at the same center can cross when their axes differ.
- If the player drops outside a valid position or cancels the drag, remove the preview and leave the match in its original slot.
- On a valid drop, remove the preview and animate the match directly from its source slot to its target slot, rotating it if needed. The game module commits the move once the match reaches the target slot. It then checks the solution and saves progress. Block new moves until the transfer finishes.
- Use the same match animation for live play and video replay. Record only accepted transfers. Reset starts a new attempt with a new history. Viewing a hint or solution preserves the layout and history.
- Store the pickup, path, and rotation of each accepted mouse or touch drag along with the transfer. Make **Pozrieť video** available for a nonempty attempt and show it beside **Ďalšia úloha** after success. Generate a playable, downloadable file from the saved attempt on demand.
- Switching categories clears unfinished attempts in the category being left. Returning restores the category's current puzzle and queue. **Predchádzajúca úloha** reopens the previous visited puzzle in the current category. A puzzle solved at least once remains eligible for **Ďalšia úloha** after an attempt reset.

## Two development branches

- Start both branches from the same initial commit on `main`. Agree on the puzzle, slot, and move types and exercise them with one test puzzle. Represent a match position by its slot ID and a move by its source and target slot IDs. The game module checks occupancy, move validity, and the final layout. The interface owns the visual position during a transfer.
- `codex/game-core-pwa`, developer 1. Own game rules, the catalog, progress and move history, mobile sensors, the PWA, and release. Prepare offline launch after the first visit and publish over HTTPS.
- `codex/board-ui-video`, developer 2. Own the visual design, 2D board, match animation, input, help screen, print view, video, title, and icons.
- Coordinate shared contract changes with both developers. Merge the game module first. Then update the interface branch from `main` and test the integration. Each developer keeps their Codex prompts for the shared log.
- Early in development, check gestures and video export on real phones. Before submission, test desktop Chrome and Firefox, Android Chrome, and iPhone Safari. Cover valid and cancelled drops, overlap, attempt restore, category changes, the end of a shuffled cycle, installation and offline launch, printing, and playback of the downloaded video.

## Submission and defense

- The deadline is December 30, 2026 at 20:00 Bratislava time. Upload the ZIP to the system used during the semester. Each late day costs each team member five points.
- Name the archive `ZZ_priezvisko.zip`. Put the built `index.html`, build assets, `README.md`, and `AI_PROMPTS.md` at its root. Put the source and lockfile in a separate folder inside the archive. Submit a link to the working game on the school server.
- Write original game code and create your own puzzles. Copying more than ten lines (about 200 characters) of another implementation and plagiarism result in zero points for the project and an FX grade. Disclose AI use in `README.md`. Each team member must be able to explain how the submitted work functions.
- The rubric totals 60 points. Responsive layout and drag and drop: 10. Catalog and structure: 6. PWA: 8. Video: 10. Progress, hints, solutions, instructions, and print: 10. Overall functionality, design, favicon, and puzzle count: 10. Mobile sensors: 6.

# Mission: Complete UX/UI Redesign of Werewolf God

Act as a **Senior Product Designer, UX/UI Architect, and Game UX Specialist**, with extensive experience designing intuitive interfaces for interactive applications, tabletop games, game master tools, and mobile-first products.

You are working on **Werewolf God**, an already functional web application designed to help moderators (game masters) manage Werewolf / Mafia RPG sessions.

Your mission is to rethink and redesign the entire user experience of the application, with a particular focus on the actual gameplay and moderation experience.

**IMPORTANT: This is a planning and discovery task only. DO NOT implement anything, modify files, or start coding.** Your deliverable is a comprehensive, technically grounded implementation plan.

---

## 1. Project Context

Werewolf God is already a relatively mature application.

The following things are already implemented:
- The application is deployed and accessible.
- The main game mechanics are functional.
- A significant portion of the game's characters and special roles have already been implemented.
- The moderator can configure and start games.
- Existing game state management and game logic are already working.

We are NOT looking to rebuild the game engine or redesign its rules.

We want to preserve existing functionality while dramatically improving how moderators interact with the application.

Think of this as a major product redesign rather than a simple visual facelift.

The current experience feels visually unappealing and, more importantly, unnecessarily complicated for the person moderating the game.

Our goal is to make the application feel like a polished, modern, professional product.

---

## 2. Core Product Vision: A Guided, Slide-Based Gameplay Experience

The most important design decision is the introduction of a **step-by-step, presentation-like gameplay interface**.

Once a game starts, the moderator should no longer feel like they are navigating a traditional dashboard full of buttons, cards, and information.

Instead, gameplay should feel like following a guided presentation, where each screen represents one clear action or instruction.

The moderator should always know:
1. What is happening right now?
2. What do I need to do?
3. What information do I need to communicate to the players?
4. What should I do next?

The interface should minimize cognitive load and eliminate ambiguity.

### Example: Night Phase

Imagine a typical night sequence:

**Slide 1 — Everyone goes to sleep**
- Display a clear, prominent instruction: "The village goes to sleep."
- Show a simple visual indication of the current phase.
- Moderator confirms completion.
- Advances to the next slide.

**Slide 2 — Wake up the Werewolves**
- Display: "Wake up the Werewolves."
- Provide any necessary contextual information.
- Moderator confirms completion.
- Advances.

**Slide 3 — Werewolves choose their victim**
- Display: "Who do the Werewolves want to eliminate?"
- Provide a simple player selection interface.
- Once a player is selected, the moderator confirms the action.
- Advances.

**Slide 4 — Wake up the Seer**
- Display: "Wake up the Seer."
- Moderator confirms when the player is awake.

**Slide 5 — Seer chooses a player**
- Display: "Who does the Seer want to investigate?"
- Moderator selects a player.
- Confirms the selection.

**Slide 6 — Communicate the investigation result**
- Display the result clearly and privately to the moderator.
- Example: "Tell the Seer that this player IS a Werewolf" or "Tell the Seer that this player IS NOT a Werewolf."
- Moderator communicates the result to the player.
- Confirms completion and advances.

This is just an illustrative example. The actual sequence must be derived from the existing game mechanics and character implementations.

### Navigation and Interaction

The experience should behave like a presentation or guided wizard:

- One primary action per screen whenever possible.
- Clear "Next" and "Back" navigation.
- Large, accessible navigation controls.
- Support for keyboard navigation on desktop.
- Touch-friendly interactions on mobile.
- A visible indication of progress through the current phase.
- Ability to review previous steps without accidentally repeating game actions.
- Clear distinction between informational screens and screens requiring moderator input.
- Confirmation before potentially irreversible actions.
- Contextual feedback after important actions.

The moderator should never have to wonder whether an action was completed successfully.

### Important UX Principle

**One screen = one clear responsibility.**

Avoid overwhelming the moderator with multiple unrelated decisions on a single screen.

However, do not create unnecessary slides for trivial operations. Group related information when doing so improves the experience without increasing cognitive load.

---

## 3. Design Direction and Visual Identity

We also want a substantial visual redesign.

The current application should evolve into something that feels like a carefully designed, premium game moderation tool.

Explore a visual identity that combines:

- Mystery and suspense.
- Werewolf / medieval village atmosphere.
- Dark fantasy aesthetics.
- Modern SaaS usability.
- Excellent readability and accessibility.

Do not assume that a dark interface is automatically the right solution. Evaluate the best visual direction for the product.

Consider:
- Color palette.
- Typography.
- Iconography.
- Spacing and visual hierarchy.
- Buttons and interactive components.
- Cards and player representations.
- Animations and transitions.
- Loading, success, warning, and error states.
- Empty states.
- Desktop and mobile layouts.

The visual identity should be cohesive across the entire application, including the initial configuration experience and the gameplay interface.

The gameplay interface, however, should have its own distinctive visual treatment.

### Design References and Inspiration

Consider the UX principles found in:
- Modern presentation software.
- Guided onboarding experiences.
- Modern mobile-first applications.
- Board game companion applications.
- Professional game master tools.

Do not blindly copy existing products. Extract useful interaction patterns and adapt them to Werewolf God.

---

## 4. Mobile-First Experience

Mobile usability is a critical requirement.

Assume that moderators will frequently operate the game using a smartphone while simultaneously interacting with players in person.

The interface must therefore:
- Work exceptionally well on small screens.
- Have large touch targets.
- Avoid unnecessary scrolling.
- Keep essential actions immediately accessible.
- Avoid dense layouts and excessive text.
- Provide intuitive swipe or arrow-based navigation where appropriate.
- Maintain consistent navigation patterns.

Desktop should also be excellent, but mobile must not feel like a compromised version of the desktop interface.

Think about how someone would operate this application while standing in front of a group of players, with only one hand available to interact with the phone.

---

## 5. Understanding the Existing Application

Before proposing any solution, thoroughly inspect the existing codebase.

Understand:
- Application architecture.
- Frontend framework and component structure.
- Routing and navigation.
- Game state management.
- Game lifecycle and phases.
- Character/role definitions.
- Night action execution.
- Daytime interactions.
- Player elimination and protection mechanics.
- Special character abilities.
- Game persistence and loading.
- Existing UI components and design system.

Identify how the current game sequence is actually implemented.

Do not invent game rules or assume that every character follows the same interaction pattern.

The new guided experience must accommodate:
- Different character abilities.
- Different action types.
- Conditional actions.
- Characters that require selections.
- Characters that produce information.
- Characters that can protect, eliminate, investigate, or modify other actions.
- Characters with passive abilities.
- Situations where an action is skipped.
- Situations where multiple characters interact with the same event.

The experience must remain flexible enough to support new characters and mechanics in the future.

**The redesign must reuse the existing game engine and business logic whenever possible.**

Avoid duplicating game rules in the UI layer.

---

## 6. Architectural Considerations

Evaluate how the guided gameplay experience should be implemented technically.

Consider whether the existing game state can support a sequence of guided steps or whether an additional presentation/orchestration layer is necessary.

Explore the possibility of defining gameplay steps through a structured and extensible model.

For example, a step could contain:
- Unique identifier.
- Title.
- Instruction for the moderator.
- Description or contextual information.
- Type of interaction.
- Required moderator action.
- Completion condition.
- Next-step behavior.
- Conditional visibility.
- Associated character or game phase.
- Relevant player information.

This is only a conceptual example, not a mandatory implementation.

The architecture should make it easy to:
- Add new characters.
- Introduce new steps.
- Handle conditional sequences.
- Skip irrelevant steps.
- Resume an interrupted game.
- Navigate backward safely.
- Preserve game state.
- Prevent accidental duplicate actions.
- Handle unexpected game states.

Evaluate the implications of browser refreshes, persisted sessions, and resuming an existing game.

Do not introduce unnecessary architectural complexity.

---

## 7. Scope of the Redesign

Evaluate the complete application experience, not just the gameplay screens.

Consider the following areas:

1. Landing page / initial experience.
2. New game configuration.
3. Existing game loading.
4. Player management.
5. Character and role assignment.
6. Game initialization.
7. Guided night sequence.
8. Guided daytime sequence.
9. Voting and elimination.
10. Special character abilities.
11. Game history and relevant information.
12. Game completion.
13. Game summary and post-game experience.

Identify which areas need:
- Complete redesign.
- Minor UX improvements.
- No changes because they already work well.

The priority is the gameplay experience, but the entire product should have a coherent visual identity.

---

## 8. Deliverables: Required Planning Output

After analyzing the codebase, produce a structured implementation plan with the following sections.

### A. Current State Assessment
- Describe the current application architecture.
- Explain how the gameplay flow currently works.
- Identify the biggest UX/UI problems.
- Identify existing components and functionality worth preserving.
- Identify technical limitations and risks.

### B. Proposed Product Experience
Describe the new experience from the moderator's perspective.

Explain:
- How the moderator enters a game.
- How gameplay navigation works.
- How night and day phases are presented.
- How character actions are handled.
- How selections and confirmations work.
- How conditional actions are displayed.
- How the moderator understands progress.
- How the experience adapts to mobile and desktop.

Include concrete examples of screens and interactions.

### C. Proposed Design System
Define a cohesive visual direction.

Include:
- Design concept and rationale.
- Color palette with suggested HEX values.
- Typography recommendations.
- Spacing and layout principles.
- Button hierarchy.
- Component styling.
- Iconography.
- Animation and transition guidelines.
- Accessibility considerations.

### D. Proposed Technical Architecture
Explain how the new experience integrates with the existing application.

Identify:
- Components to reuse.
- Components to refactor.
- New components to create.
- State management changes, if necessary.
- Navigation/orchestration approach.
- Data structures or interfaces needed.
- Persistence and recovery considerations.

Be specific and reference actual files, components, and modules from the repository whenever possible.

### E. Screen-by-Screen UX Specification
Create a detailed specification for the main screens.

For each screen, describe:
- Purpose.
- Information displayed.
- Primary action.
- Secondary actions.
- Navigation behavior.
- Relevant game state.
- Mobile layout.
- Edge cases.

Include representative examples of the guided gameplay sequence.

### F. Implementation Roadmap
Break the redesign into logical phases and small, independent implementation tasks.

For each task, provide:
- Task ID.
- Title.
- Description.
- Expected result.
- Files/modules likely to be affected.
- Dependencies.
- Acceptance criteria.
- Complexity estimate (S/M/L).
- Suggested model tier (advanced or economical).

Organize tasks to allow execution using cheaper models whenever possible.

The advanced model should be reserved for architectural decisions, complex game-flow orchestration, and tasks requiring deep understanding of the overall system.

Routine component implementation, styling, isolated refactoring, and tests should be executable with cheaper models.

### G. Risks and Validation Strategy
Identify:
- Potential regressions in existing game mechanics.
- Risks related to backward navigation.
- Risks related to asynchronous actions.
- Persistence and recovery risks.
- Mobile usability risks.
- Accessibility concerns.

Define how each phase should be validated.

Include regression testing to guarantee that existing game rules and character abilities continue working correctly.

### H. Final Recommendations
Conclude with:
- The recommended design direction.
- The recommended technical approach.
- The most important architectural decisions.
- The recommended implementation order.
- Tasks that should be handled by the advanced model.
- Tasks that can safely be delegated to cheaper models.

---

## 9. Important Constraints

1. Do not implement anything during this task.
2. Do not modify existing files.
3. Do not rebuild or replace the game engine without a compelling technical reason.
4. Do not break existing game mechanics or character abilities.
5. Do not assume that all game actions are linear or unconditional.
6. Avoid overengineering.
7. Prioritize clarity, simplicity, and reliability over visual complexity.
8. Design for real-world usage by a moderator interacting with actual players.
9. Prefer reusable components and a maintainable design system.
10. Make recommendations based on the actual repository, not generic assumptions.

**The ultimate objective is to transform Werewolf God into an intuitive, beautiful, mobile-first game moderation experience where the moderator can confidently run an entire session by simply following one clear instruction at a time.**

Take the time necessary to understand the existing system before proposing the solution. Quality of analysis and planning is more important than speed.
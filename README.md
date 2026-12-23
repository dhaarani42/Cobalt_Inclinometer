# GRAVELINE: THE BALANCE PROTOCOL

A self-contained, browser-playable 2D cargo-balancing game. Open `index.html` in a modern browser; no build step or server is required. It can also be hosted as static files.

## Controls

- **Mouse:** select a balance node and click its − / + trim controls.
- **A / D** or **← / →:** lower / raise the selected node angle.
- **Q / E:** make a fine trim.
- **Space:** engage or release the travel stabiliser.
- **P / Esc:** pause or resume.
- **R:** restart the current run.
- **1 / 2 / 3:** select a node directly.
- Use the on-screen **SOUND ON/OFF** button to toggle generated interface sounds.

## The two runs

1. **The Deep Mine** introduces route compensation with two balance nodes, a gentler route and no magnetic tremors or EMP.
2. **The Ore Storm** unlocks after the first safe delivery. Its heavier load encounters magnetic torque and EMP bursts that temporarily disable the last-adjusted node.

The cargo tilt is simulated from route slope, the weighted correction of each node, and any magnetic torque. Angular inertia and damping determine how quickly the carrier follows that target. Excess tilt consumes cargo integrity; crossing the run's tilt limit or losing all integrity ends the haul.

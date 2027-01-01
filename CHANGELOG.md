# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2027-01-01

### Added

- Bring in your solves from SolveArena, with their dates, scrambles, penalties and cross colours
- Tap or click the scramble picture to see it large
- Your best and your mean under the time, beside the averages
- On a phone, search has a handle to tap or pull down, and a larger close button

### Changed

- In a narrow window, the list of solves and the scramble picture sit side by side
- With everything hidden, the scramble has more space above it
- The arrows around "Skip" are evenly spaced

### Fixed

- On Android, the tap that stopped the timer could still press +2, DNF or the bin, and change or delete the solve
- Tapping outside search or a sheet also pressed what was behind it

## [1.0.3] - 2027-01-01

### Fixed

- On a touch screen, the tap that stopped the timer could also press +2, DNF or the bin, and change or delete the solve

## [1.0.2] - 2027-01-01

### Fixed

- On a slow start, Skip could say it was open in another window when it wasn't
- "Use it here" could fail, with the other window taking the timer straight back

## [1.0.1] - 2027-01-01

### Fixed

- An edit made after the device's clock had been ahead could stay on that device and never sync. Edits that got stuck this way are sent after updating

## [1.0.0] - 2027-01-01

The first release.

### Added

- A timer for every WCA event and FTO, with scrambles and a picture of each. Start with space, a touch, two hands, or the mouse if you turn that on
- Layouts for a full screen, half a screen, a narrow window beside a video, phones and tablets, upright or on their side
- Training sets: every scramble ends in one of the PLL, OLL or F2L cases you picked
- Speed check, which finds the algorithms that cost you most in real solves
- Averages from ao5 to ao100, bests, a graph, and averages for each cross colour
- Copy a scramble, a time, or an average with its scrambles
- Show or hide each part of the timer page, or press `\` for only the scramble and the time
- Search for everything, a key for almost everything, and undo
- Bring in csTimer solves, and save files for Skip or csTimer
- An optional account, by email or Google, that syncs between devices
- Works without a connection, and installs as an app

[1.1.0]: https://github.com/Melkoh02/skip/releases/tag/v1.1.0
[1.0.3]: https://github.com/Melkoh02/skip/releases/tag/v1.0.3
[1.0.2]: https://github.com/Melkoh02/skip/releases/tag/v1.0.2
[1.0.1]: https://github.com/Melkoh02/skip/releases/tag/v1.0.1
[1.0.0]: https://github.com/Melkoh02/skip/releases/tag/v1.0.0

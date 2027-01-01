# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.4.1] - 2027-01-01

### Fixed

- On the Times page, the highlight behind a number ran into the one beside it

## [1.4.0] - 2027-01-01

### Added

- Standard deviation, median, middle half, +2 and DNF rates, and time spent solving on the Times page
- How often you're under each time
- How much you solve, and how fast, per day, week, month or year
- Your last 1,000 solves, beside the last 50, the last 100 and all of them
- The standard deviation of an average, when you open it

### Changed

- Cross colour bars show how often you use each colour, with its mean beside it
- Cross colours are compared with the solves around them in your most used colour, and what can still be chance is grey
- The graph of a long history shows the middle of each group of solves and where half of them lie
- The choice of how many solves to show applies to every graph on the page

### Fixed

- Cross colour bars all looked about the same length
- The graph was titled "Getting faster", also when you weren't

## [1.3.0] - 2027-01-01

### Added

- Move all solves of a session into another one of the same event, from the "…" beside the sessions. Undo puts them back

## [1.2.0] - 2027-01-01

### Added

- Choose which session imported solves go to. Without a choice they still get a session of their own
- Find solves on the Times page by time, number, date, penalty, comment, case, cross colour or moves of the scramble, and sort them by date or time
- Search also brings up solves of the current session
- New 3×3 solves get a usual cross colour once cross colours are on: white, until you change it in the settings
- The cloud at the top shows when Skip is syncing. Opening it says how far it is or what is wrong, and shows the newest solve on the device

### Changed

- The list on the Times page scrolls straight to any solve, also with tens of thousands
- A new device opens at the session of your last solve, and shows solves while they come in
- Everything that can be pressed reacts to the mouse, and sheets, messages and pages move more smoothly

### Fixed

- A first download that was cut off started again from nothing
- When the device was full, changes that couldn't be stored were forgotten. Skip now keeps trying, and warns before you close it
- Large uploads could time out on a slow connection
- Long solve numbers touched the time in narrow windows
- Messages came in sideways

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

[1.4.1]: https://github.com/Melkoh02/skip/releases/tag/v1.4.1
[1.4.0]: https://github.com/Melkoh02/skip/releases/tag/v1.4.0
[1.3.0]: https://github.com/Melkoh02/skip/releases/tag/v1.3.0
[1.2.0]: https://github.com/Melkoh02/skip/releases/tag/v1.2.0
[1.1.0]: https://github.com/Melkoh02/skip/releases/tag/v1.1.0
[1.0.3]: https://github.com/Melkoh02/skip/releases/tag/v1.0.3
[1.0.2]: https://github.com/Melkoh02/skip/releases/tag/v1.0.2
[1.0.1]: https://github.com/Melkoh02/skip/releases/tag/v1.0.1
[1.0.0]: https://github.com/Melkoh02/skip/releases/tag/v1.0.0

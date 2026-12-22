# Trace

Live video scopes for your Mac. Read levels and color from a capture card, webcam, NDI feed or your screen, and match up to 4 cameras. Free.

```sh
curl -fsSL https://malloyjoshua.github.io/trace-releases/install.sh | sh
```

Paste that into Terminal and press Return. Trace installs and opens. Or [download the disk image](https://github.com/malloyjoshua/trace-releases/releases/download/channel/Trace.dmg), or [see it on the Trace page](https://malloyjoshua.github.io/trace-releases/).

Needs macOS 14 or newer, Apple silicon or Intel.

[![The Trace window on a sample still, with all eight views on: picture, waveform, RGB overlay, RGB parade, YCbCr parade, vectorscope, histogram and CIE chart.](https://malloyjoshua.github.io/trace-releases/images/window-1440.webp)](https://malloyjoshua.github.io/trace-releases/)

*A sample still, not a real camera.*

## What it shows

- **Eight views, any mix at once:** picture, waveform, RGB overlay, RGB parade, YCbCr parade, vectorscope, histogram and CIE chart.
- **False color and zebra** on the picture.
- **Numbers under the scopes:** black, white, average, red, green, blue, and how much is over 100% or under 0%. Stills and screens can't go past those, so there it's how much is at each.
- **Focus** shows one feed, large. **Compare** puts up to 4 feeds side by side and measures each against a reference camera, in numbers and in a plain sentence such as "Warmer than Cam A, 3% darker".

Trace reads a video signal's own levels, in 10-bit from most 10-bit sources. Stills, screens and Blackmagic RGB 4:4:4 are read in 8-bit.

## Install

**With Terminal**

1. Press Command-Space, type `Terminal` and press Return.
2. Paste the line at the top of this page and press Return. If you rarely use Terminal, macOS may warn about pasting. Click **Paste Anyway**, or [read the script](https://malloyjoshua.github.io/trace-releases/install.sh) first.
3. Trace goes into Applications and opens. It needs no password.

**With the disk image**

1. Open [Trace.dmg](https://github.com/malloyjoshua/trace-releases/releases/download/channel/Trace.dmg) and drag Trace into Applications.
2. Open Trace from your Applications folder. macOS says it can't check it, because Trace isn't notarized by Apple. Click **Done** (**Cancel** on macOS 14), not **Move to Trash**.
3. Open the Apple menu > **System Settings > Privacy & Security**. Scroll down to the line about Trace and click **Open Anyway**. The button is there for about an hour after macOS blocks Trace. If it's gone, open Trace again.
4. macOS asks once more. Click **Open Anyway** again, then enter your Mac password or use Touch ID. Trace opens.

Either way, Trace checks for updates once a day and offers to install them. To check sooner, choose **Check for Updates** in the Trace menu.

## What each input needs

| Input | What it needs |
|---|---|
| USB capture card or webcam | Nothing to install if your Mac sees it as a camera. HDMI and SDI cameras go through the card. |
| NDI® | Install the free [NDI Tools](https://ndi.video/tools/) from [ndi.video](https://ndi.video), then click **Look for NDI Sources**. Tried with version 5 only. |
| Blackmagic SDI or HDMI device | Install Blackmagic's [Desktop Video](https://www.blackmagicdesign.com/support), then reopen Trace. Not tried on real hardware yet. |
| Screen or app window | Pick it in Trace. |
| Movie or still | Drop it on the window. Trace opens the ones that open in QuickTime Player or Preview. |
| Test signal | Built in. |

Allow camera or local network access when macOS asks.

## What it can't do yet

This is an early version.

- It has only been tried on Apple silicon with macOS 26.
- Blackmagic input hasn't been tried on real hardware.
- Screen capture levels are approximate. macOS converts the screen before Trace sees it.
- Above 1920 wide, Trace samples the picture, so a tiny highlight in 4K can be missed.
- There are no HDR scales, PQ or HLG.
- Movies loop without sound and can't be paused.

Something wrong? [Report a problem](https://github.com/malloyjoshua/trace-releases/issues).

## Trademarks

NDI® is a registered trademark of Vizrt NDI AB. Blackmagic is a registered trademark of Blackmagic Design Pty Ltd. Trace is not made or endorsed by either.

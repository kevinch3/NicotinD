# Casting to UPnP renderers

NicotinD can play on UPnP AV MediaRenderers (network speakers, AV receivers, smart TVs, software
renderers). They appear in the same device picker as your other browser tabs
([remote-playback.md](remote-playback.md)); pick one and it becomes the output.

Off by default.

## Settings

| Variable                  | Default   | Meaning                                                                                          |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------------ |
| `NICOTIND_CAST_ENABLED`   | off       | Turn casting on                                                                                  |
| `NICOTIND_CAST_DISCOVERY` | on        | Search the local network by SSDP multicast, every minute                                         |
| `NICOTIND_CAST_DEVICES`   | *(empty)* | Comma-separated renderers to add by hand: a device description URL, or a host to ask by unicast  |
| `NICOTIND_CAST_BASE_URL`  | *(auto)*  | The URL a renderer fetches audio from. Auto is this machine's address on the renderer's network  |

In a Docker bridge network, multicast discovery finds nothing and the automatic address is the
container's: set `NICOTIND_CAST_DEVICES` (a description URL is the reliable form) and
`NICOTIND_CAST_BASE_URL` (the host's address and published port). With host networking both work
unset.

The base URL should be plain HTTP on the local network. Many renderers cannot do HTTPS.

## How it fits into remote playback

`CastController` (`services/cast/controller.ts`) registers each renderer as a device in every
user's `PlaybackStateManager`. While one is the output, the server does what a receiving tab would:

- executes `COMMAND`s (`SET_TRACK`, `PLAY`, `PAUSE`, `SEEK`, `VOLUME`, `NEXT`, `PREV`),
- polls the renderer every 2 s and reports progress (`reportProgress`),
- advances the session queue when a track ends,
- releases the session when the renderer stops answering.

The device picker shows a volume slider while a speaker is the output. The server reads the
speaker's volume (`GetVolume`) when the session starts and every fifth poll, and the slider stays
disabled until that speaker has answered (`volumeDeviceId`). The number follows the slider while
dragging; the speaker gets the value on release.

A renderer is one speaker: if another user picks it, the previous user's session ends.

The protocol work is done by `@sonn-audio/node-upnp` (discovery, DIDL-Lite, play/pause/stop,
volume). `UpnpRenderer` adds `Seek`, `GetPositionInfo`, `GetTransportInfo` and `GetVolume` with the library's
SOAP helpers.

## Stream URLs and authentication

A renderer cannot send headers, so the URL carries a cast token (`mintCastToken`): an HMAC bound to
one user and one path (one stream or one cover), valid for six hours, accepted only on `GET`/`HEAD`
from the query string. A password change or disabling the account revokes it. The session token and
the media key are never given to a renderer.

The original file is sent when the renderer says it can play the format (`GetProtocolInfo`),
otherwise the stream URL asks for MP3. That transcode needs transcoding enabled in Settings, except
for Ogg/Opus sources. With forced transcoding on, the URL always asks for MP3: the server would
otherwise pick its own format, which the renderer may not play.

## Limitations

- Plays on a renderer are not recorded in listening history.
- Radio does not top up the queue while a renderer is the output; playback stops at the end of the
  queue.
- No gapless playback: the next track is sent after the previous one ends.
- No events (GENA): changes made on the renderer itself show up within one poll.

## Not built

Chromecast (CASTv2), proposed in [cast-integration.md](cast-integration.md), would be a second
`Renderer` implementation behind the same controller. There is
no settings page for renderers; they are configured by environment.

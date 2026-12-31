#!/bin/sh
# Optional rebuild from the original Sound effects reel. The shipped game uses the MP3.
set -eu
source=${1:?Pass the source WAV file}
mkdir -p public/audio
ffmpeg -loglevel error -y -i "$source" -ac 1 -ar 44100 -af "
  volume='if(between(t,5.35,7.2),6,if(between(t,7.2,9.5),10,1))':eval=frame,
  alimiter=limit=0.75:level=false:latency=true" -codec:a libmp3lame -b:a 80k public/audio/workshop.mp3

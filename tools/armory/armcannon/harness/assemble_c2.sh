#!/bin/bash
# usage: assemble.sh <numFrames>   (frames are f00000.jpg … contiguous)
set -e; cd /workspace/armvid; NF=$1; I=1.1; O=1.5; FPS=24
python3 mix_c2.py $I $O $NF
G=$(python3 -c "print($NF/$FPS)")
OUT=/workspace/alienonape/armory_2026-10-30/preview/armory_v1_1920x1080.mp4
ffmpeg -v error -y -loop 1 -framerate $FPS -t $I -i card_intro_c.png -framerate $FPS -i frames_c2/f%05d.jpg -loop 1 -framerate $FPS -t $O -i card_outro_c.png -i mix_c.wav \
 -filter_complex "[0:v]format=yuv420p,fade=in:st=0:d=0.3,fade=out:st=$(python3 -c "print($I-0.4)"):d=0.4,setsar=1[a];[1:v]trim=end_frame=$NF,setpts=PTS-STARTPTS,format=yuv420p,fade=in:st=0:d=0.25,setsar=1[b];[2:v]format=yuv420p,fade=in:st=0:d=0.4,fade=out:st=$(python3 -c "print($O-0.6)"):d=0.6,setsar=1[c];[a][b][c]concat=n=3:v=1:a=0[v]" \
 -map "[v]" -map 3:a -r $FPS -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart $OUT
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of compact $OUT

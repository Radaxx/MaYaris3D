#!/bin/zsh
# go.sh script lot… : une instance de Blender par lot, en parallèle
cd ${0:h}; S=$1; shift; i=0; mkdir -p lots
for l in $@; do i=$((i+1)); (timeout 110 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P $S.py -- lots/$S-$i-$$.json $l </dev/null 2>&1 | grep -v "^Blender\|^$\|quit\|fake user" | tail -14) & done; wait

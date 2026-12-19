#!/bin/sh
# Headless Chrome that reports a finger: no hover + coarse pointer.
exec google-chrome --blink-settings=primaryHoverType=1,availableHoverTypes=1,primaryPointerType=2,availablePointerTypes=2 "$@"

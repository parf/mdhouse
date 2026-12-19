#!/bin/sh
# Headless Chrome that reports a mouse: hover + fine pointer.
exec google-chrome --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 "$@"

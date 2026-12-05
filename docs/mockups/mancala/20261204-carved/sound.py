"""Render quiet, synchronized wood and stone impacts for the demonstration film."""
from array import array
import math
import random
import struct
import sys
import wave

rate = 44100
duration = 13.34
channels = [array('f', [0]) * round(rate * duration) for _ in range(2)]
rng = random.Random(59)

def drop(time, pit, gain):
    x = 5.3 if pit == 6 else (pit - 2.5 if pit < 6 else 9.5 - pit) * 1.47
    pan = max(-.65, min(.65, x * .10))
    tune = rng.uniform(.89, 1.14)
    start = round(time * rate)
    for i in range(round(.14 * rate)):
        t = i / rate
        def mode(hz, decay):
            return math.sin(2 * math.pi * hz * tune * t) * math.exp(-t / decay)
        v = gain * min(t / .0006, 1) * (
            .34 * mode(570, .016) + .14 * mode(1120, .009)
            + .30 * mode(2280, .021) + .09 * mode(3630, .012)
            + rng.uniform(-.15,.15) * math.exp(-t / .003))
        for ch, direction in enumerate((-1, 1)):
            channels[ch][start+i] += v * math.sqrt((1 + direction * pan) / 2)

def sow(time, source, amount):
    for j in range(amount):
        pit = (source + j + 1) % 14
        if pit == 13:
            pit = 0
        t = time + .52 + .43*j + .59
        drop(t,pit,.46 if pit == 6 else .39)
        drop(t+.069,pit,.09)
    return time + .52 + .43*amount + .27

end = sow(.9,0,6)
end = sow(end+1.2,5,8)
for i in range(10):
    drop(end+.45+i*.065+.80,6,.30)
with wave.open(sys.argv[1], 'wb') as f:
    f.setparams((2,2,rate,0,'NONE',''))
    frames = bytearray()
    for left,right in zip(*channels):
        frames.extend(struct.pack('<hh', round(left*32767), round(right*32767)))
    f.writeframes(frames)

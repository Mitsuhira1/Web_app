"""撮った PNG(out/ と stamps_out/)を、アプリで使う WebP にする。"""
import glob, os
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(H, "..", "..", "web", "pc-firebase", "assets")
for f in glob.glob(H + "/out/*.png"):
    Image.open(f).convert("RGB").resize((320, 320), Image.LANCZOS).save(f"{A}/game-icons/{os.path.basename(f)[:-4]}.webp", quality=88, method=6)
for f in glob.glob(H + "/stamps_out/*.png"):
    Image.open(f).convert("RGBA").save(f"{A}/stamps/{os.path.basename(f)[:-4]}.webp", quality=88, method=6)

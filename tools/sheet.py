# 찍은 사진을 한 장에 모은다: python tools/sheet.py 결과이름 칸수 사진이름...
import sys
from PIL import Image
out, cols, names = sys.argv[1], int(sys.argv[2]), sys.argv[3:]; ims = [Image.open(f'shots/{n}.png').convert('RGB') for n in names]; w = 1680 // cols; h = round(w * ims[0].height / ims[0].width); c = Image.new('RGB', (w * cols, h * ((len(ims) + cols - 1) // cols)))
for i, m in enumerate(ims): c.paste(m.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
c.save(f'shots/{out}.png')

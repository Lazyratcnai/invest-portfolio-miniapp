"""Generate 81x81 tabBar icons as valid PNG files without any external deps."""
import struct
import zlib
import os

SIZE = 81
ICONS_DIR = os.path.join(os.path.dirname(__file__), 'miniprogram', 'assets', 'icons')

def create_png(pixels):
    """Create a PNG from a list of rows, each row is list of (R,G,B,A) tuples."""
    raw = b''
    for row in pixels:
        raw += b'\x00'  # filter: none
        for r, g, b, a in row:
            raw += struct.pack('BBBB', r, g, b, a)
    
    compressed = zlib.compress(raw)
    
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    
    ihdr = struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0)  # 8bit RGBA
    
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', compressed)
    png += chunk(b'IEND', b'')
    return png

def draw_icon(draw_func, color, bg=(0,0,0,0)):
    """Create an icon with transparent background, calling draw_func to set pixels."""
    pixels = [[[bg[0], bg[1], bg[2], bg[3]] for _ in range(SIZE)] for _ in range(SIZE)]
    draw_func(pixels, color)
    return pixels

def set_pixel(pixels, x, y, color):
    if 0 <= x < SIZE and 0 <= y < SIZE:
        pixels[y][x] = list(color)

def draw_circle(pixels, color, cx, cy, r, filled=True):
    for y in range(SIZE):
        for x in range(SIZE):
            dist = ((x - cx)**2 + (y - cy)**2) ** 0.5
            if filled:
                if dist <= r:
                    set_pixel(pixels, x, y, color)
            else:
                if r - 1.5 <= dist <= r + 0.5:
                    set_pixel(pixels, x, y, color)

def draw_rect(pixels, color, x1, y1, x2, y2, filled=True):
    for y in range(max(0, y1), min(SIZE, y2+1)):
        for x in range(max(0, x1), min(SIZE, x2+1)):
            if filled:
                set_pixel(pixels, x, y, color)
            else:
                if x == x1 or x == x2 or y == y1 or y == y2:
                    set_pixel(pixels, x, y, color)

def draw_home(pixels, color):
    """House icon for 首页."""
    # Roof (triangle)
    cx = 40
    for y in range(15, 42):
        half = int((y - 15) * 0.93)
        for x in range(cx - half, cx + half + 1):
            set_pixel(pixels, x, y, color)
    # Body
    draw_rect(pixels, color, 22, 42, 58, 64)
    # Door
    draw_rect(pixels, [0,0,0,0], 34, 48, 46, 64)

def draw_portfolio(pixels, color):
    """Pie chart icon for 组合."""
    cx, cy, r = 40, 40, 24
    # Full circle
    draw_circle(pixels, color, cx, cy, r)
    # Slice line 1 (vertical from center)
    for i in range(r):
        set_pixel(pixels, cx, cy - i, [0,0,0,0])
    # Slice line 2 (45 degree)
    for i in range(r):
        x = int(cx + i * 0.707)
        y = int(cy - i * 0.707)
        set_pixel(pixels, x, y, [0,0,0,0])
        set_pixel(pixels, x+1, y, [0,0,0,0])
    # Fill one slice with lighter color
    for y2 in range(SIZE):
        for x2 in range(SIZE):
            dist = ((x2-cx)**2 + (y2-cy)**2) ** 0.5
            if dist <= r:
                dx, dy = x2-cx, y2-cy
                # top-right slice between vertical and 45deg
                if dy < 0 and dx > 0 and dx < -dy:
                    set_pixel(pixels, x2, y2, [color[0], color[1], color[2], color[3]//2])

def draw_profile(pixels, color):
    """Person icon for 我的."""
    # Head
    draw_circle(pixels, color, 40, 25, 10)
    # Body (arc)
    for y in range(42, 66):
        for x in range(SIZE):
            dist = ((x-40)**2 + (y-55)**2) ** 0.5
            if 20 <= dist <= 26 and y >= 42:
                set_pixel(pixels, x, y, color)
    # Fill body area
    for y in range(42, 66):
        for x in range(SIZE):
            dist = ((x-40)**2 + (y-55)**2) ** 0.5
            if dist < 20 and y >= 42:
                set_pixel(pixels, x, y, color)

# Colors
GRAY = (153, 153, 153, 255)      # #999999 unselected
DARK = (51, 51, 51, 255)         # #333333 selected

icons = {
    'tab-home.png': (draw_home, GRAY),
    'tab-home-active.png': (draw_home, DARK),
    'tab-portfolio.png': (draw_portfolio, GRAY),
    'tab-portfolio-active.png': (draw_portfolio, DARK),
    'tab-profile.png': (draw_profile, GRAY),
    'tab-profile-active.png': (draw_profile, DARK),
}

os.makedirs(ICONS_DIR, exist_ok=True)

for name, (draw_func, color) in icons.items():
    pixels = draw_icon(draw_func, color)
    png_data = create_png(pixels)
    filepath = os.path.join(ICONS_DIR, name)
    with open(filepath, 'wb') as f:
        f.write(png_data)
    print(f'Created: {name} ({len(png_data)} bytes)')

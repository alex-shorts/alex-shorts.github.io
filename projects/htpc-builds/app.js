(function () {
  "use strict";

  const P = (sheet, col, row, cols, rows) => ({ sheet, col, row, cols, rows });

  const CASES = {
    popmini: { id: "popmini", name: "Fractal Design Pop Mini Silent Black Solid", price: 102.99, store: "Adorama", href: "https://www.adorama.com/fractal-design-pop-mini-silent-micro-atx-tower-case/p/fdcpos1m01", desc: "Minimalist matte-black mini tower with sound-dampening mats and two 5.25\" bays hidden behind a magnetic front cover.", specs: "mATX · cooler up to 170 mm · GPU up to 340 mm · ATX PSU up to 150 mm · 2 hidden 5.25\" bays · 2 front USB-A", pic: P("cases", 0, 0, 4, 2), coolerMax: 170, frontUsb: 2 },
    gd09: { id: "gd09", name: "SilverStone Grandia GD09B", price: 126.54, store: "Amazon", href: "https://www.amazon.com/dp/B00KHO0MRK", desc: "Horizontal case styled like AV stereo gear, with one 5.25\" bay and room for ATX boards.", specs: "ATX / mATX · 440 × 170 × 358 mm · cooler up to 138 mm · GPU up to 309 mm (12.2\") · 1× 5.25\" bay · 2 front USB-A", pic: P("cases", 1, 0, 4, 2), coolerMax: 138, frontUsb: 2 },
    ml04: { id: "ml04", name: "SilverStone Milo ML04B", price: 117.61, store: "Amazon", href: "https://www.amazon.com/dp/B07PD8CL7P", desc: "Slim horizontal HTPC case with a brushed-aluminum flip door that hides the 5.25\" drive.", specs: "mATX · 440 × 105 × 350 mm · cooler up to 70 mm · low-profile expansion cards only · 1× 5.25\" bay", pic: P("cases", 2, 0, 4, 2), coolerMax: 70, lowProfileOnly: true, note: "Front USB count not confirmed" },
    pb600: { id: "pb600", name: "be quiet! Pure Base 600 Black", price: 99.9, store: "Amazon", href: "https://www.amazon.com/quiet-Pre-Installed-Repositionable-Removable-Adjustable/dp/B01N7PGIPS", desc: "Sound-insulated tower with quiet Pure Wings 2 fans and two 5.25\" bays behind a clean front panel.", specs: "ATX / mATX · 492 × 220 × 470 mm · cooler up to 165 mm · ATX PSU · 2× 5.25\" bays · 2 front USB-A", pic: P("cases", 3, 0, 4, 2), coolerMax: 165, frontUsb: 2 },
    popsilent: { id: "popsilent", name: "Fractal Design Pop Silent Black Solid", price: 84.99, store: "Amazon", href: "https://www.amazon.com/Fractal-Design-Silent-Black-Solid/dp/B08KTMY385", desc: "The full-size Pop Silent: sound-damped solid panels and hidden 5.25\" bays, with more room inside than the Mini.", specs: "ATX / mATX · cooler up to 170 mm · GPU up to 380 mm · ATX PSU up to 170 mm · 2 front USB-A", pic: P("cases", 0, 1, 4, 2), coolerMax: 170, frontUsb: 2 },
    core1100: { id: "core1100", name: "Fractal Design Core 1100", price: 37.49, store: "Best Buy", href: "https://www.bestbuy.com/product/fractal-design-core-1100-black-micro-atx-mini-tower-pc-case-black/J3L5HQRKJR/sku/6416712", desc: "Compact, plain mini tower with a brushed-look front and two internal 5.25\" bays.", specs: "mATX · 410 × 175 × 368 mm · cooler up to 148 mm · GPU up to 350 mm · 2× 5.25\" bays · 2 front USB-A", pic: P("cases", 1, 1, 4, 2), coolerMax: 148, frontUsb: 2 },
    ml03: { id: "ml03", name: "SilverStone Milo ML03B", price: 96.76, store: "Amazon", href: "https://www.amazon.com/SilverStone-Technology-Aluminum-Micro-ATX-ML03B-x/dp/B0986CVXQN", desc: "Slim horizontal HTPC case with an aluminum front and one 5.25\" optical bay.", specs: "mATX · 440 × 105 × 340 mm · cooler up to 70 mm · low-profile cards only · ATX PSU up to 140 mm · 1× 5.25\" bay · 2 front USB-A", pic: P("cases", 2, 1, 4, 2), coolerMax: 70, lowProfileOnly: true, frontUsb: 2 },
  };

  const CPUS = {
    r5500: { id: "r5500", name: "AMD Ryzen 5 5500", price: 102.0, store: "Amazon", href: "https://www.amazon.com/dp/B09VCJ171S", desc: "Six-core AM4 processor that includes the Wraith Stealth cooler; it has no built-in graphics, so it needs a graphics card.", specs: "6 cores / 12 threads · 65W · AM4 · no integrated graphics · Wraith Stealth included", pic: P("cpus", 0, 0, 4, 2), socket: "AM4", igpu: false, cores: "6 cores / 12 threads" },
    r5600: { id: "r5600", name: "AMD Ryzen 5 5600", price: 146.0, store: "Amazon", href: "https://www.amazon.com/AMD-5600-12-Thread-Unlocked-Processor/dp/B09VCHR1VH", desc: "Faster six-core AM4 chip with the Wraith Stealth cooler; also needs a graphics card for video.", specs: "6 cores / 12 threads · AM4 · Wraith Stealth included", pic: P("cpus", 1, 0, 4, 2), socket: "AM4", igpu: false, cores: "6 cores / 12 threads" },
    r5700x: { id: "r5700x", name: "AMD Ryzen 7 5700X", price: 188.98, store: "Amazon", href: "https://www.amazon.com/AMD-5700X-16-Thread-Unlocked-Processor/dp/B09VCHQHZ6", desc: "Eight-core AM4 chip that gives Cursor and overnight scans more threads; needs a graphics card.", specs: "8 cores / 16 threads · 65W · AM4", pic: P("cpus", 2, 0, 4, 2), socket: "AM4", igpu: false, cores: "8 cores / 16 threads" },
    i314100: { id: "i314100", name: "Intel Core i3-14100", price: 129.99, store: "Amazon", href: "https://www.amazon.com/dp/B0CQ1S3L53", desc: "Four-core Intel chip with UHD 730 graphics and Quick Sync, which handles 4K media transcoding without a graphics card.", specs: "4 cores / 8 threads · LGA1700 · UHD Graphics 730 · stock cooler included", pic: P("cpus", 3, 0, 4, 2), socket: "LGA1700", igpu: true, cores: "4 cores / 8 threads" },
    i512400: { id: "i512400", name: "Intel Core i5-12400", price: 174.02, store: "Amazon", href: "https://www.amazon.com/dp/B09NMPD8V2", desc: "Six-core Intel chip with built-in UHD 730 graphics, a step up for gaming and background server work.", specs: "6 cores / 12 threads · LGA1700 · UHD Graphics 730", pic: P("cpus", 0, 1, 4, 2), socket: "LGA1700", igpu: true, cores: "6 cores / 12 threads" },
    i514400: { id: "i514400", name: "Intel Core i5-14400", price: 169.98, store: "Amazon", href: "https://www.amazon.com/dp/B0CQ1M1YXM", desc: "Ten-core Intel chip with built-in graphics, the strongest processor option for the budget build.", specs: "10 cores (6P + 4E) / 16 threads · LGA1700 · integrated graphics", pic: P("cpus", 1, 1, 4, 2), socket: "LGA1700", igpu: true, cores: "10 cores / 16 threads" },
    i312100: { id: "i312100", name: "Intel Core i3-12100", price: 109.99, store: "Amazon", href: "https://www.amazon.com/Intel-Core-i3-12100-Quad-core-Processor/dp/B09NPHJLPT", desc: "Lower-cost four-core Intel chip with built-in UHD 730 graphics.", specs: "4 cores / 8 threads · LGA1700 · UHD Graphics 730", pic: P("cpus", 2, 1, 4, 2), socket: "LGA1700", igpu: true, cores: "4 cores / 8 threads", note: "Only 1 left at last check" },
  };

  const COOLERS = {
    ax120: { id: "ax120", name: "Thermalright Assassin X 120 SE", price: 17.9, store: "Amazon", href: "https://www.amazon.com/dp/B0C4FFDYHL", desc: "Quiet 120 mm tower cooler that replaces the louder stock cooler.", specs: "148 mm tall · 120 mm PWM fan · AM4 and LGA1700", pic: P("coolers", 0, 0, 5, 1), coolerH: 148, sockets: ["AM4", "LGA1700"] },
    axp90: { id: "axp90", name: "Thermalright AXP90-X47 Black", price: 20.9, store: "Amazon", href: "https://www.amazon.com/dp/B0D3BRXZ6G", desc: "Low-profile cooler for slim horizontal cases.", specs: "47 mm tall · 92 mm slim PWM fan", pic: P("coolers", 1, 0, 5, 1), coolerH: 47 },
    u12s: { id: "u12s", name: "Noctua NH-U12S redux", price: 59.95, store: "Amazon", href: "https://www.amazon.com/dp/B08WPDD6GD", desc: "Noctua's quiet single-tower cooler with a low-noise 120 mm fan.", specs: "158 mm tall · 120 mm fan · Intel and AMD", pic: P("coolers", 2, 0, 5, 1), coolerH: 158, sockets: ["AM4", "LGA1700"] },
    l9a: { id: "l9a", name: "Noctua NH-L9a-AM4 chromax.black", price: 59.95, store: "Amazon", href: "https://www.amazon.com/Noctua-NH-L9a-AM4-chromax-Black-Low-Profile-Cooler/dp/B083LQVX5W", desc: "Very low-profile, quiet Noctua cooler made for AMD AM4.", specs: "37 mm tall · AM4 only", pic: P("coolers", 3, 0, 5, 1), coolerH: 37, sockets: ["AM4"] },
    l9i: { id: "l9i", name: "Noctua NH-L9i-17xx", price: 49.95, store: "Amazon", href: "https://www.amazon.com/Noctua-NH-L9i-17xx-Premium-Low-Profile-LGA1700/dp/B09HCLB7M3", desc: "Very low-profile, quiet Noctua cooler made for Intel LGA1700.", specs: "37 mm tall · LGA1700", pic: P("coolers", 4, 0, 5, 1), coolerH: 37, sockets: ["LGA1700"] },
    stockAmd: { id: "stockAmd", name: "AMD Wraith Stealth (included with CPU)", price: 0, store: "Included", href: "", desc: "The stock cooler that comes in the Ryzen box, at no extra cost.", specs: "Stock cooler · AM4" },
    stockIntel: { id: "stockIntel", name: "Intel stock Laminar cooler (included with CPU)", price: 0, store: "Included", href: "", desc: "The stock cooler that comes with the Intel processor, at no extra cost.", specs: "About 47 mm tall · LGA1700", coolerH: 47, sockets: ["LGA1700"] },
  };

  const BOARDS = {
    b550m: { id: "b550m", name: "MSI B550M PRO-VDH WiFi", price: 89.99, store: "Amazon", href: "https://www.amazon.com/dp/B089D1YG11", desc: "AM4 micro-ATX board with built-in Wi-Fi and Bluetooth, two M.2 slots and four SATA ports.", specs: "AM4 · DDR4 · Wi-Fi/BT · 2× M.2 · 4× SATA · 6 rear USB-A", pic: P("boards", 0, 0, 3, 2), socket: "AM4", rearUsb: 6, wifi: true },
    ds3h: { id: "ds3h", name: "Gigabyte B550M DS3H AC", price: 119.99, store: "Amazon", href: "https://www.amazon.com/GIGABYTE-B550M-DS3H-AC-Motherboard/dp/B08R5736B3", desc: "AM4 micro-ATX board with built-in Wi-Fi and eight USB-A ports on the back.", specs: "AM4 · DDR4 · Wi-Fi · 8 rear USB-A", pic: P("boards", 1, 0, 3, 2), socket: "AM4", rearUsb: 8, wifi: true },
    b550a: { id: "b550a", name: "ASUS Prime B550M-A WiFi II", price: 99.99, store: "Amazon", href: "https://www.amazon.com/ASUS-II-RyzenTM-Motherboard-Addressable/dp/B0B5M97W1T", desc: "AM4 micro-ATX board with Wi-Fi 6, Bluetooth and HDMI 2.1.", specs: "AM4 · DDR4 · Wi-Fi 6/BT · 2× M.2 · 4× SATA · 6 rear USB-A", pic: P("boards", 2, 0, 3, 2), socket: "AM4", rearUsb: 6, wifi: true },
    h610: { id: "h610", name: "MSI PRO H610M-G DDR4 V1", price: 109.99, store: "Amazon", href: "https://www.amazon.com/dp/B0FHG8244F", desc: "Intel micro-ATX board with HDMI 2.1 and Ethernet; Wi-Fi is not built in.", specs: "LGA1700 · DDR4 · HDMI 2.1 · 1× M.2 · 4× SATA · 6 rear USB-A · no built-in Wi-Fi", pic: P("boards", 0, 1, 3, 2), socket: "LGA1700", rearUsb: 6, wifi: false },
    b760p: { id: "b760p", name: "MSI PRO B760M-P DDR4", price: 113.09, store: "Amazon", href: "https://www.amazon.com/MSI-PRO-B760M-P-DDR4-Motherboard/dp/B0BZ9T4KF6", desc: "Intel B760 micro-ATX board with four DDR4 slots and two M.2 slots.", specs: "LGA1700 · DDR4 · 2× M.2 · 4× SATA · 5 rear USB-A + 1 USB-C", pic: P("boards", 1, 1, 3, 2), socket: "LGA1700", rearUsb: 5, note: "Wi-Fi not confirmed" },
    b760ax: { id: "b760ax", name: "Gigabyte B760M DS3H AX DDR4", price: 139.99, store: "Walmart", href: "https://www.walmart.com/ip/1198093304", desc: "Intel B760 micro-ATX board with built-in Wi-Fi 6E and 2.5 Gb Ethernet.", specs: "LGA1700 · DDR4 · Wi-Fi 6E · 2.5GbE", pic: P("boards", 2, 1, 3, 2), socket: "LGA1700", wifi: true, note: "Rear USB count not confirmed" },
  };

  const RAMS = {
    sp16: { id: "sp16", name: "Silicon Power 16GB (2×8GB) DDR4-3200", price: 129.97, store: "Amazon", href: "https://www.amazon.com/dp/B08QV1V17R", desc: "Dual-channel 16GB kit, leaving two slots free for a later upgrade.", specs: "2× 8GB · DDR4-3200 · CL16", pic: P("ram", 0, 0, 5, 1) },
    lpx16: { id: "lpx16", name: "Corsair Vengeance LPX 16GB (2×8GB) DDR4-3200", price: 149.99, store: "Amazon", href: "https://www.amazon.com/Corsair-VENGEANCE-3200MHz-Compatible-Computer/dp/B07RS1G6XW", desc: "Low-profile dual-channel 16GB kit from Corsair.", specs: "2× 8GB · DDR4-3200 · CL16", pic: P("ram", 4, 0, 5, 1), note: "Photo shows the same Corsair LPX design in the 32GB kit" },
    crucial16: { id: "crucial16", name: "Crucial 16GB (2×8GB) DDR4-3200", price: 127.9, store: "Amazon", href: "https://www.amazon.com/dp/B08C53LL9J", desc: "Dual-channel 16GB kit from Crucial.", specs: "2× 8GB · DDR4-3200 · CL22", pic: P("ram", 3, 0, 5, 1) },
    lpx32: { id: "lpx32", name: "Corsair Vengeance LPX 32GB (2×16GB) DDR4-3200", price: 269.99, store: "Amazon", href: "https://www.amazon.com/dp/B07RW6Z692", desc: "32GB kit that gives Cursor, the media server and games plenty of memory.", specs: "2× 16GB · DDR4-3200 · CL16", pic: P("ram", 4, 0, 5, 1) },
    tt8: { id: "tt8", name: "Timetec 8GB DDR4-3200", price: 57.99, store: "Newegg", href: "https://www.newegg.com/timetec-extreme-performance-8gb-ddr4-3200-cas-latency-cl16-memory-black/p/2R8-001A-00001", desc: "Single 8GB stick; a second matching stick can be added later for 16GB dual-channel.", specs: "1× 8GB · DDR4-3200 · single-channel", pic: P("ram", 1, 0, 5, 1) },
    tt16: { id: "tt16", name: "Timetec 16GB (2×8GB) DDR4-3200", price: 106.99, store: "Amazon", href: "https://www.amazon.com/dp/B07P6F97B1", desc: "Dual-channel 16GB kit, the easiest upgrade for the budget build.", specs: "2× 8GB · DDR4-3200 · CL22", pic: P("ram", 2, 0, 5, 1) },
  };

  const GPUS = {
    rtx3050: { id: "rtx3050", name: "Gigabyte RTX 3050 WINDFORCE OC V2 6GB", price: 249.99, store: "Amazon", href: "https://www.amazon.com/dp/B0DQK4XSC7", desc: "Full-height NVIDIA card with CUDA for fast filter scans; its fans stop completely at idle.", specs: "191 mm long · 70W · no PCIe power cable · zero-RPM idle · full height", pic: P("gpus", 0, 0, 3, 1), gpuKind: "nvidia", lowProfile: false },
    msi3050lp: { id: "msi3050lp", name: "MSI GeForce RTX 3050 LP 6G OC", price: 279.0, store: "Adorama", href: "https://www.adorama.com/msi-geforce-rtx-3050-lp-oc-6gb-gddr6-low-profile-graphics-card/p/msig3050lp6c", desc: "Low-profile NVIDIA card with CUDA that fits the slim Milo cases.", specs: "Low profile · 70W · 2× HDMI", pic: P("gpus", 1, 0, 3, 1), gpuKind: "nvidia", lowProfile: true },
    a380: { id: "a380", name: "51RISC Intel Arc A380 Low Profile 6GB", price: 209.99, store: "Amazon", href: "https://www.amazon.com/dp/B0HV3S8ZKX", desc: "Low-profile Intel card that fits slim cases, but it has no NVIDIA CUDA for the fastest scans.", specs: "Low profile · 6GB GDDR6 · single slot", pic: P("gpus", 2, 0, 3, 1), gpuKind: "intel", lowProfile: true },
    igpu: { id: "igpu", name: "Integrated graphics (no graphics card)", price: 0, store: "—", href: "", desc: "Uses the processor's built-in graphics; fine for media and light games, slower for overnight scans.", specs: "No added cost · needs a CPU with integrated graphics", gpuKind: "none" },
  };

  const PSUS = {
    a550bn: { id: "a550bn", name: "MSI MAG A550BN 550W Bronze", price: 52.12, store: "Amazon", href: "https://www.amazon.com/dp/B0991W1HKT", desc: "Compact ATX power supply with a quiet 120 mm low-noise fan.", specs: "550W · 80+ Bronze · ATX · 5-year warranty", pic: P("psus", 0, 0, 4, 1) },
    cl550: { id: "cl550", name: "ASRock Challenger CL-550B 550W Bronze", price: 39.99, store: "Amazon", href: "https://www.amazon.com/dp/B0DG9TJZ3Y", desc: "Budget ATX power supply with a 120 mm fan that stays slow at low loads.", specs: "550W · 80+ Bronze · ATX · 5-year warranty", pic: P("psus", 1, 0, 4, 1) },
    cx650: { id: "cx650", name: "Corsair CX650 650W Bronze", price: 71.19, store: "Amazon", href: "https://www.amazon.com/Corsair-CX550M-Modular-Supply-Bronze/dp/B093NVY3TY", desc: "Corsair's low-noise ATX power supply with extra headroom.", specs: "650W · 80+ Bronze · ATX · non-modular", pic: P("psus", 2, 0, 4, 1) },
    montech: { id: "montech", name: "Montech Century II 550W Gold", price: 69.9, store: "Walmart", href: "https://www.walmart.com/ip/20479863300", desc: "Fully modular 80+ Gold unit whose fan stops at low load, good for a quiet always-on PC.", specs: "550W · 80+ Gold · ATX · zero-RPM mode · 10-year warranty", pic: P("psus", 3, 0, 4, 1) },
  };

  const SSDS = {
    ssd512: { id: "ssd512", name: "GARMESE 512GB PCIe Gen3 NVMe", price: 72.19, store: "Amazon", href: "https://www.amazon.com/dp/B0GZNTZSK1", desc: "512GB boot drive for Windows, Cursor and a starter library.", specs: "512GB · M.2 2280 · up to 1,800 MB/s read", pic: P("ssds", 0, 0, 5, 1), capacity: "512GB" },
    vansuny: { id: "vansuny", name: "Vansuny 256GB NVMe", price: 45.99, store: "Amazon", href: "https://www.amazon.com/dp/B0GSCV3SM9", desc: "Small boot drive; add a hard drive later for movies and music.", specs: "256GB · M.2 2280 · PCIe 3.0", pic: P("ssds", 1, 0, 5, 1), capacity: "256GB", note: "Only 3 left at last check" },
    p400: { id: "p400", name: "Patriot P400 Lite 1TB", price: 141.99, store: "Walmart", href: "https://www.walmart.com/ip/12890564328", desc: "1TB Gen4 drive with room for games and part of the movie library.", specs: "1TB · M.2 2280 · PCIe Gen4", pic: P("ssds", 2, 0, 5, 1), capacity: "1TB" },
    nv3: { id: "nv3", name: "Kingston NV3 1TB", price: 156.99, store: "Amazon", href: "https://www.amazon.com/dp/B0DBR3DZWG", desc: "1TB Gen4 drive from Kingston.", specs: "1TB · M.2 2280 · up to 6,000 MB/s", pic: P("ssds", 3, 0, 5, 1), capacity: "1TB" },
    inland2tb: { id: "inland2tb", name: "INLAND QN460 2TB NVMe", price: 249.99, store: "Amazon", href: "https://www.amazon.com/dp/B0F6DBLKBH", desc: "2TB Gen4 drive that holds the operating system plus a good share of the library.", specs: "2TB · M.2 2280 · up to 6,000 MB/s read", pic: P("ssds", 4, 0, 5, 1), capacity: "2TB" },
  };

  const STORAGE = {
    none: { id: "none", name: "No extra storage", price: 0, store: "—", href: "", desc: "Keep only the SSD for now and add a library drive later.", specs: "—" },
    barra4: { id: "barra4", name: "Seagate BarraCuda 4TB 3.5\" HDD", price: 210.0, store: "Amazon", href: "https://www.amazon.com/dp/B07D9C7SQH", desc: "Internal hard drive for roughly 100 or more Blu-ray rips.", specs: "4TB · 3.5\" · 5400 RPM · SATA", pic: P("storage", 0, 0, 3, 1), drive35: true, capacity: "4TB" },
    barra8: { id: "barra8", name: "Seagate BarraCuda 8TB 3.5\" HDD", price: 299.99, store: "Amazon", href: "https://www.amazon.com/Seagate-BarraCuda-Internal-Drive-3-5-Inch/dp/B07H289S7C/", desc: "Larger internal hard drive for a big movie and music library.", specs: "8TB · 3.5\" · SATA", pic: P("storage", 1, 0, 3, 1), drive35: true, capacity: "8TB", note: "Only 1 left at last check" },
    kingspec: { id: "kingspec", name: "KingSpec 1TB 2.5\" SATA SSD", price: 113.21, store: "Amazon", href: "https://www.amazon.com/dp/B0H2DM7KP5", desc: "Silent 2.5\" SSD that can sit in one of the ICY DOCK hot-swap bays.", specs: "1TB · 2.5\" · SATA · no moving parts", pic: P("storage", 2, 0, 3, 1), drive35: false, capacity: "1TB SSD" },
  };

  const BLURAY = {
    bu50nset: { id: "bu50nset", name: "BU50N 4K UHD Blu-ray writer set", price: 177.79, store: "Amazon", href: "https://www.amazon.com/dp/B09XTBXM67", desc: "Slim internal 4K UHD writer that reads and burns Blu-ray, BDXL and M-DISC, mounted in a 5.25\" bay by the ICY DOCK cage.", specs: "BU50N $113.39 + ICY DOCK MB732SPO-B $54.98 + StarTech slimline SATA cable $9.42 · reads 4K UHD · writes Blu-ray", pic: P("bluray", 0, 0, 5, 1), writer: true, links: [{ label: "BU50N writer", href: "https://www.amazon.com/dp/B09XTBXM67" }, { label: "ICY DOCK cage", href: "https://www.amazon.com/dp/B07K8R7L45" }, { label: "Slimline SATA cable", href: "https://www.amazon.com/dp/B004ZMYA8C" }] },
    bu40nset: { id: "bu40nset", name: "BU40N 4K UHD Blu-ray writer set", price: 221.39, store: "Amazon", href: "https://www.amazon.com/dp/B0GVFJ2ZBW", desc: "Another slim internal 4K UHD writer with BDXL and M-DISC support, mounted the same way with the ICY DOCK cage and slimline cable.", specs: "BU40N $156.99 + ICY DOCK MB732SPO-B $54.98 + StarTech slimline SATA cable $9.42 · writes Blu-ray", pic: P("bluray", 4, 0, 5, 1), writer: true, links: [{ label: "BU40N writer", href: "https://www.amazon.com/dp/B0GVFJ2ZBW" }, { label: "ICY DOCK cage", href: "https://www.amazon.com/dp/B07K8R7L45" }, { label: "Slimline SATA cable", href: "https://www.amazon.com/dp/B004ZMYA8C" }] },
    bc12: { id: "bc12", name: "BC-12B1ST 5.25\" Blu-ray combo drive", price: 169.47, store: "Amazon", href: "https://www.amazon.com/dp/B0FNRBV8D4", desc: "Full-size internal drive that reads Blu-rays but burns only DVDs and CDs.", specs: "5.25\" SATA · reads Blu-ray · writes DVD/CD only · no 4K UHD listed", pic: P("bluray", 3, 0, 5, 1), writer: false },
  };

  const ACC = {
    none: { id: "none", name: "No accessories", price: 0, store: "—", href: "", desc: "Add a remote or hub later.", specs: "—" },
    remote: { id: "remote", name: "Pepper Jobs air-mouse remote", price: 31.99, store: "Amazon", href: "https://www.amazon.com/dp/B078NT49MJ", desc: "2.4 GHz remote with a gyro pointer and backlit keyboard for couch control and streaming sites.", specs: "2.4 GHz USB receiver · uses 1 USB-A port", pic: P("acc", 0, 0, 3, 1) },
    hub: { id: "hub", name: "RSHTECH powered 4-port USB 3.0 hub", price: 21.99, store: "Amazon", href: "https://www.amazon.com/dp/B07HMZSRS7", desc: "Powered hub with individual switches, handy for keeping the controller dongles out in the open.", specs: "4× USB 3.0 · uses 1 USB port", pic: P("acc", 1, 0, 3, 1), hub: true },
    remotehub: { id: "remotehub", name: "Air-mouse remote + USB hub", price: 53.98, store: "Amazon", href: "https://www.amazon.com/dp/B078NT49MJ", desc: "Both the remote and the powered hub.", specs: "$31.99 remote + $21.99 hub", pic: P("acc", 0, 0, 3, 1), hub: true, links: [{ label: "Air-mouse remote", href: "https://www.amazon.com/dp/B078NT49MJ" }, { label: "USB hub", href: "https://www.amazon.com/dp/B07HMZSRS7" }] },
    wifi: { id: "wifi", name: "FENVI Wi-Fi 6E AX210 desktop kit", price: 25.26, store: "Amazon", href: "https://www.amazon.com/FENVI-AX210NGW-M-2-NGFF-AX5400Mbps/dp/B07SPSJ95R", desc: "Adds Wi-Fi 6E and Bluetooth to a board with an open M.2 Wi-Fi slot, such as the H610M-G.", specs: "M.2 2230 A+E · Intel AX210 · Bluetooth", pic: P("acc", 2, 0, 3, 1), wifiCard: true },
  };

  const BUILDS = {
    A: {
      name: "Build A · under $1,000",
      budget: 1000,
      slots: [
        { id: "case", label: "Case", options: [CASES.popmini, CASES.gd09, CASES.ml04, CASES.pb600] },
        { id: "cpu", label: "Processor", options: [CPUS.r5500, CPUS.r5600, CPUS.r5700x] },
        { id: "cooler", label: "CPU cooler", options: [COOLERS.ax120, COOLERS.axp90, COOLERS.u12s, COOLERS.l9a] },
        { id: "board", label: "Motherboard", options: [BOARDS.b550m, BOARDS.ds3h, BOARDS.b550a] },
        { id: "ram", label: "Memory", options: [RAMS.sp16, RAMS.lpx16, RAMS.crucial16, RAMS.lpx32] },
        { id: "gpu", label: "Graphics card", options: [GPUS.rtx3050, GPUS.msi3050lp, GPUS.a380] },
        { id: "psu", label: "Power supply", options: [PSUS.a550bn, PSUS.cl550, PSUS.cx650, PSUS.montech] },
        { id: "ssd", label: "SSD", options: [SSDS.ssd512, SSDS.p400, SSDS.nv3, SSDS.inland2tb] },
        { id: "storage", label: "Extra storage", options: [STORAGE.none, STORAGE.barra4, STORAGE.barra8, STORAGE.kingspec] },
        { id: "bluray", label: "Blu-ray drive", options: [BLURAY.bu50nset, BLURAY.bu40nset, BLURAY.bc12] },
        { id: "acc", label: "Accessories", options: [ACC.none, ACC.remote, ACC.hub, ACC.remotehub] },
      ],
      defaults: { case: "popmini", cpu: "r5500", cooler: "ax120", board: "b550m", ram: "sp16", gpu: "rtx3050", psu: "a550bn", ssd: "ssd512", storage: "none", bluray: "bu50nset", acc: "none" },
    },
    B: {
      name: "Build B · under $600",
      budget: 600,
      slots: [
        { id: "case", label: "Case", options: [CASES.core1100, CASES.popmini, CASES.ml04, CASES.ml03] },
        { id: "cpu", label: "Processor", options: [CPUS.i314100, CPUS.i512400, CPUS.i514400, CPUS.i312100] },
        { id: "cooler", label: "CPU cooler", options: [COOLERS.stockIntel, COOLERS.ax120, COOLERS.axp90, COOLERS.l9i] },
        { id: "board", label: "Motherboard", options: [BOARDS.h610, BOARDS.b760p, BOARDS.b760ax] },
        { id: "ram", label: "Memory", options: [RAMS.tt8, RAMS.tt16, RAMS.crucial16, RAMS.sp16] },
        { id: "gpu", label: "Graphics (integrated / add later)", options: [GPUS.igpu, GPUS.rtx3050, GPUS.msi3050lp, GPUS.a380] },
        { id: "psu", label: "Power supply", options: [PSUS.cl550, PSUS.a550bn, PSUS.cx650, PSUS.montech] },
        { id: "ssd", label: "SSD", options: [SSDS.vansuny, SSDS.ssd512, SSDS.nv3, SSDS.inland2tb] },
        { id: "storage", label: "Extra storage", options: [STORAGE.none, STORAGE.barra4, STORAGE.barra8, STORAGE.kingspec] },
        { id: "bluray", label: "Blu-ray drive", options: [BLURAY.bu50nset, BLURAY.bu40nset, BLURAY.bc12] },
        { id: "acc", label: "Accessories", options: [ACC.none, ACC.remote, ACC.hub, ACC.wifi] },
      ],
      defaults: { case: "core1100", cpu: "i314100", cooler: "stockIntel", board: "h610", ram: "tt8", gpu: "igpu", psu: "cl550", ssd: "vansuny", storage: "none", bluray: "bu50nset", acc: "none" },
    },
  };

  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function pick(b, sel, slot) {
    const s = BUILDS[b].slots.find((x) => x.id === slot);
    const found = s ? s.options.find((o) => o.id === sel[slot]) : undefined;
    return found ?? (s ? s.options[0] : STORAGE.none);
  }

  function total(b, sel) {
    return BUILDS[b].slots.reduce((sum, s) => sum + pick(b, sel, s.id).price, 0);
  }

  function warnings(b, sel) {
    const w = [];
    const c = pick(b, sel, "case");
    const cpu = pick(b, sel, "cpu");
    const cooler = pick(b, sel, "cooler");
    const board = pick(b, sel, "board");
    const gpu = pick(b, sel, "gpu");
    const storage = pick(b, sel, "storage");
    const bd = pick(b, sel, "bluray");
    const acc = pick(b, sel, "acc");
    if (cooler.coolerH !== undefined && c.coolerMax !== undefined && cooler.coolerH > c.coolerMax) {
      w.push({ level: "danger", text: cooler.name + " is " + cooler.coolerH + " mm tall, but the " + c.name + " fits coolers up to " + c.coolerMax + " mm." });
    }
    if (cooler.sockets && cpu.socket && !cooler.sockets.includes(cpu.socket)) {
      w.push({ level: "danger", text: cooler.name + " does not fit the " + cpu.socket + " socket of the " + cpu.name + "." });
    }
    if (cpu.socket && board.socket && cpu.socket !== board.socket) {
      w.push({ level: "danger", text: cpu.name + " (" + cpu.socket + ") does not fit the " + board.name + " (" + board.socket + ")." });
    }
    if (c.lowProfileOnly && gpu.gpuKind !== "none" && !gpu.lowProfile) {
      w.push({ level: "danger", text: "The " + c.name + " takes low-profile cards only, so the full-height " + gpu.name + " will not fit." });
    }
    if (gpu.gpuKind === "none" && !cpu.igpu) {
      w.push({ level: "danger", text: "The " + cpu.name + " has no integrated graphics, so the PC needs a graphics card to show a picture." });
    }
    if (gpu.gpuKind === "none" && cpu.igpu) {
      w.push({ level: "warning", text: "Running on integrated graphics: fine for movies and light games, but overnight filter scans run on the processor and are slower than with NVIDIA CUDA." });
    }
    if (gpu.gpuKind === "intel") {
      w.push({ level: "warning", text: "The Arc A380 is not an NVIDIA card, so the Whisper scans cannot use CUDA." });
    }
    if (bd.writer === false) {
      w.push({ level: "warning", text: "The BC-12B1ST reads Blu-rays but cannot burn them, so it cannot make Blu-ray backups." });
    }
    if (storage.drive35 && (c.id === "ml03" || c.id === "ml04")) {
      w.push({ level: "warning", text: "Check 3.5\" drive space in the " + c.name + ": its 5.25\" bay is taken by the Blu-ray drive and cage." });
    }
    const usb = board.rearUsb !== undefined && c.frontUsb !== undefined ? board.rearUsb + c.frontUsb : undefined;
    if (usb !== undefined && usb < 5 && !acc.hub) {
      w.push({ level: "warning", text: "About " + usb + " USB-A ports available, fewer than the 5 needed for four 8BitDo dongles plus the remote receiver. Add the USB hub." });
    }
    if (board.wifi === false && !acc.wifiCard) {
      w.push({ level: "warning", text: "The " + board.name + " has no built-in Wi-Fi, so it needs Ethernet at the TV or the Wi-Fi kit." });
    }
    const t = total(b, sel);
    if (t >= BUILDS[b].budget) {
      w.push({ level: "danger", text: "This selection is " + money(t - BUILDS[b].budget) + " over the " + money(BUILDS[b].budget) + " budget." });
    }
    return w;
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function thumbHtml(pic, label) {
    if (!pic) {
      return `<div class="thumb placeholder">${escapeHtml(label)}</div>`;
    }
    return `<div class="thumb"><img src="sheet_${escapeHtml(pic.sheet)}.jpg" alt="${escapeHtml(label)}" style="width:${pic.cols * 100}%;height:${pic.rows * 100}%;left:${-pic.col * 100}%;top:${-pic.row * 100}%"></div>`;
  }

  function budgetHtml(value, budget) {
    const over = value >= budget;
    const pct = Math.min(100, (value / budget) * 100);
    const label = over
      ? money(value - budget) + " over " + money(budget)
      : money(budget - value) + " left under " + money(budget);
    return `<div class="budget"><div class="budget-track"><div class="budget-fill${over ? " over" : ""}" style="width:${pct}%"></div></div><div class="budget-label${over ? " over" : ""}">${escapeHtml(label)}</div></div>`;
  }

  const state = {
    view: "A",
    selA: { ...BUILDS.A.defaults },
    selB: { ...BUILDS.B.defaults },
  };

  function selFor(b) {
    return b === "A" ? state.selA : state.selB;
  }

  function setSel(b, next) {
    if (b === "A") state.selA = next;
    else state.selB = next;
  }

  function cardHtml(b, slot, o, selected) {
    const sel = selFor(b);
    const diff = o.price - pick(b, sel, slot.id).price;
    const chooseLabel = diff === 0 ? "Choose" : diff > 0 ? "Choose (+" + money(diff) + ")" : "Choose (−" + money(-diff) + ")";
    const links = o.links
      ? `<div class="links">${o.links.map((l) => `<a href="${escapeHtml(l.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)}</a>`).join("")}</div>`
      : o.href
        ? `<div class="links"><a href="${escapeHtml(o.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml("View at " + o.store)}</a></div>`
        : "";
    return `<article class="card${selected ? " selected" : ""}">
      ${thumbHtml(o.pic, o.price === 0 ? "No extra cost" : o.name)}
      <div class="name">${escapeHtml(o.name)}</div>
      <div class="price-row"><span class="price">${money(o.price)}</span><span class="store">${escapeHtml(o.store)}</span></div>
      <p class="desc">${escapeHtml(o.desc)}</p>
      <p class="specs">${escapeHtml(o.specs)}</p>
      ${o.note ? `<p class="note">${escapeHtml(o.note)}</p>` : ""}
      ${links}
      ${selected ? `<div class="selected-label">Selected</div>` : `<button type="button" class="choose" data-build="${b}" data-slot="${slot.id}" data-opt="${o.id}">${escapeHtml(chooseLabel)}</button>`}
    </article>`;
  }

  function buildView(b) {
    const sel = selFor(b);
    const t = total(b, sel);
    const ws = warnings(b, sel);
    const intro = b === "A"
      ? "The NVIDIA build: fast CUDA filter scans and stronger family gaming. Pick one card in each part to update the total."
      : "The budget always-on build: Intel integrated graphics and Quick Sync, low idle power. Pick one card in each part to update the total.";
    const warnBlock = ws.length
      ? `<div class="warns">${ws.map((x) => `<p class="warn ${x.level}">${escapeHtml(x.text)}</p>`).join("")}</div>`
      : `<p class="ok">No compatibility problems found with this selection.</p>`;
    const slots = BUILDS[b].slots.map((slot) => `
      <section class="section">
        <h2>${escapeHtml(slot.label)}</h2>
        <p class="caption">${slot.options.length} choices</p>
        <div class="grid">${slot.options.map((o) => cardHtml(b, slot, o, sel[slot.id] === o.id)).join("")}</div>
      </section>`).join("");
    return `<section class="section">
      <h2>${escapeHtml(BUILDS[b].name)} parts</h2>
      <p>${intro}</p>
      ${budgetHtml(t, BUILDS[b].budget)}
      ${warnBlock}
      <button type="button" class="reset" data-reset="${b}">Reset to default build</button>
    </section>${slots}`;
  }

  function summaryFor(b, sel) {
    const gpu = pick(b, sel, "gpu");
    const cpu = pick(b, sel, "cpu");
    const c = pick(b, sel, "case");
    const cooler = pick(b, sel, "cooler");
    const ssd = pick(b, sel, "ssd");
    const st = pick(b, sel, "storage");
    const bd = pick(b, sel, "bluray");
    const ram = pick(b, sel, "ram");
    return {
      graphics: gpu.gpuKind === "none" ? "Integrated (" + cpu.name + ")" : gpu.name,
      gaming: gpu.gpuKind === "nvidia" ? "Strong 1080p, some 1440p" : gpu.gpuKind === "intel" ? "Light-to-moderate 1080p" : cpu.igpu ? "Light 1080p (integrated)" : "No video output",
      scans: gpu.gpuKind === "nvidia" ? "Fast (NVIDIA CUDA)" : "Slower (no CUDA), fine overnight",
      noise: c.id === "popmini" || c.id === "popsilent" || c.id === "pb600" ? "Sound-damped case" : "Standard case",
      cooler: cooler.name,
      cursor: (cpu.cores ?? "") + ", " + ram.name,
      storage: ssd.capacity + " SSD" + (st.capacity ? " + " + st.capacity : ""),
      bluray: bd.writer ? "4K UHD reader and Blu-ray writer" : "Reads Blu-ray, burns DVD/CD only",
      caseName: c.name,
    };
  }

  function cell(value, danger) {
    return `<td${danger ? ' class="danger"' : ""}>${escapeHtml(value)}</td>`;
  }

  function compareView() {
    const a = summaryFor("A", state.selA);
    const bb = summaryFor("B", state.selB);
    const ta = total("A", state.selA);
    const tb = total("B", state.selB);
    const rows = [
      ["Total", money(ta), money(tb), ta >= 1000, tb >= 600],
      ["Budget", "$1,000", "$600", false, false],
      ["Case", a.caseName, bb.caseName, false, false],
      ["Case noise", a.noise, bb.noise, false, false],
      ["Graphics", a.graphics, bb.graphics, false, false],
      ["Family gaming", a.gaming, bb.gaming, false, false],
      ["Filter-scan speed", a.scans, bb.scans, false, false],
      ["Cursor (CPU, RAM)", a.cursor, bb.cursor, false, false],
      ["Storage", a.storage, bb.storage, false, false],
      ["Blu-ray", a.bluray, bb.bluray, false, false],
    ];
    const parts = BUILDS.A.slots.map((slot) => {
      const oa = pick("A", state.selA, slot.id);
      const ob = pick("B", state.selB, slot.id);
      return [slot.label, oa.name + " · " + money(oa.price), ob.name + " · " + money(ob.price)];
    });
    return `<section class="section">
      <h2>Side-by-side comparison</h2>
      <p>This compares whatever you have selected in each build tab.</p>
      <div class="table-wrap"><table>
        <thead><tr><th></th><th>Build A</th><th>Build B</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><th>${escapeHtml(r[0])}</th>${cell(r[1], r[3])}${cell(r[2], r[4])}</tr>`).join("")}</tbody>
      </table></div>
      <div class="bars">${budgetHtml(ta, 1000)}${budgetHtml(tb, 600)}</div>
    </section>
    <section class="section">
      <h2>Selected parts</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>Part</th><th>Build A</th><th>Build B</th></tr></thead>
        <tbody>${parts.map((r) => `<tr><th>${escapeHtml(r[0])}</th><td>${escapeHtml(r[1])}</td><td>${escapeHtml(r[2])}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>
    <section class="section">
      <h2>Default builds at a glance</h2>
      <div class="table-wrap"><table>
        <thead><tr><th></th><th>Build A default</th><th>Build B default</th></tr></thead>
        <tbody>
          <tr><th>Idle power</th><td>~30–45W (estimate)</td><td>~15–20W (estimate)</td></tr>
          <tr><th>Noise</th><td>Whisper-quiet: damped case, zero-RPM GPU idle</td><td>Quiet at idle; stock cooler audible under load</td></tr>
          <tr><th>Always-on cost</th><td>Higher idle draw</td><td>Lowest idle draw</td></tr>
          <tr><th>Storage growth</th><td>2× M.2 + SATA, 3.5" bays</td><td>SATA ports, 3.5" bays</td></tr>
        </tbody>
      </table></div>
    </section>`;
  }

  function render() {
    const app = document.getElementById("app");
    app.innerHTML = state.view === "A" ? buildView("A") : state.view === "B" ? buildView("B") : compareView();
    document.querySelectorAll(".seg button").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.view === state.view ? "true" : "false");
    });
    const compare = state.view === "compare";
    document.body.classList.toggle("compare-mode", compare);
    const bar = document.getElementById("floatbar");
    bar.hidden = compare;
    if (!compare) {
      const b = state.view;
      const t = total(b, selFor(b));
      const budget = BUILDS[b].budget;
      document.getElementById("float-name").textContent = (b === "A" ? "Build A" : "Build B") + " total";
      const totalEl = document.getElementById("float-total");
      totalEl.textContent = money(t);
      totalEl.classList.toggle("over", t >= budget);
      document.getElementById("float-budget").textContent = "budget " + money(budget);
    }
  }

  document.querySelector(".seg").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-view]");
    if (!btn) return;
    state.view = btn.dataset.view;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("app").addEventListener("click", (e) => {
    const choose = e.target.closest("button.choose");
    if (choose) {
      const b = choose.dataset.build;
      const next = { ...selFor(b), [choose.dataset.slot]: choose.dataset.opt };
      setSel(b, next);
      render();
      return;
    }
    const reset = e.target.closest("button.reset");
    if (reset) {
      const b = reset.dataset.reset;
      setSel(b, { ...BUILDS[b].defaults });
      render();
    }
  });

  window.HTPC = { BUILDS, total, warnings, money, state };

  render();
})();

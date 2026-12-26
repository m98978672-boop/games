-- ============================================================
-- ТРАНСПОРТНЫЙ ТАЙКУН — BUILD_IN_STUDIO.lua (СГЕНЕРИРОВАН)
-- Как собрать игру в Roblox Studio без Rojo:
--   1) Откройте Roblox Studio, вкладка View -> Command Bar.
--   2) Вставьте ВЕСЬ этот файл и нажмите Enter.
--   3) Скрипт сам создаст модули (Catalog, Builder), шаблоны езды
--      и сервер игры TT_GameServer, построит карту, города, дороги,
--      выставку техники (112 машин, 48 граждан R15, грузы, прицепы,
--      колёса, аксессуары) — отдельным комплексом от игровой карты.
--   4) Нажмите Play. Для сохранения прогресса: Game Settings ->
--      Security -> Enable Studio Access to API Services.
-- ============================================================

local CATALOG_SRC = [==========[
-- Catalog (СГЕНЕРИРОВАНО tools/gen-roblox.mjs из data.js — не править вручную).
-- 112 машин (по 28 каждого типа), 48 граждан R15, 20 грузов, 12 прицепов,
-- 12 колёс, 16 аксессуаров, 6 уровней офиса, 6 городов. Цвета — hex-числа.
local Catalog = {classes={truck={id="truck",label="Грузовики",plural="грузовики"},pickup={id="pickup",label="Пикапы",plural="пикапы"},gazelle={id="gazelle",label="Газели и фургоны",plural="газели"},car={id="car",label="Легковые",plural="легковые"}},classBase={truck={price0=1800000,priceStep=1.16,cap0=8,capStep=1.12,tank={180,520},cons={28,44},top={85,115},seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1},pickup={price0=1200000,priceStep=1.09,cap0=0.8,capStep=1.06,tank={70,110},cons={11,17},top={150,190},seats=5,trailer=true,len=5.2,wid=2,hgt=1.9},gazelle={price0=900000,priceStep=1.1,cap0=1.5,capStep=1.09,tank={70,160},cons={13,22},top={110,145},seats=2,trailer=true,len=5.8,wid=2,hgt=2.6},car={price0=550000,priceStep=1.12,cap0=0.35,capStep=1.07,tank={45,75},cons={7,13},top={160,230},seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5}},vehicles={{id="truck_1",cls="truck",name="КАМАЗ-5320",price=1902000,capacity=8,tank=270,cons=32,top=94,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.6,grip=1.01,paint=2573150,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0},{id="truck_2",cls="truck",name="КАМАЗ-5410",price=1991000,capacity=8.96,tank=461,cons=40.2,top=101,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.79,grip=1.14,paint=9056035,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.04},{id="truck_3",cls="truck",name="КАМАЗ-5511",price=2282000,capacity=10.04,tank=492,cons=41.8,top=106,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.9,grip=0.9,paint=9056035,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.07},{id="truck_4",cls="truck",name="КАМАЗ-5490",price=2863000,capacity=11.24,tank=499,cons=42.8,top=88,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.89,grip=1,paint=14722076,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.11},{id="truck_5",cls="truck",name="КАМАЗ-6520",price=3406000,capacity=12.59,tank=457,cons=28.9,top=108,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.88,grip=1.04,paint=2573150,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.15},{id="truck_6",cls="truck",name="КАМАЗ-43118",price=3634000,capacity=14.1,tank=417,cons=41.8,top=97,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.91,grip=0.95,paint=2062970,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.19},{id="truck_7",cls="truck",name="МАЗ-5440",price=4398000,capacity=15.79,tank=200,cons=33.2,top=86,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.69,grip=0.91,paint=7370880,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.22},{id="truck_8",cls="truck",name="МАЗ-6303",price=4810000,capacity=17.69,tank=339,cons=37.5,top=101,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.82,grip=1.07,paint=12633288,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.26},{id="truck_9",cls="truck",name="МАЗ-5516",price=5766000,capacity=19.81,tank=325,cons=41.5,top=86,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.93,grip=1.12,paint=11745835,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.3},{id="truck_10",cls="truck",name="Урал-4320",price=6683000,capacity=22.18,tank=429,cons=36.3,top=95,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.71,grip=0.93,paint=4160058,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.33},{id="truck_11",cls="truck",name="КрАЗ-255Б",price=7757000,capacity=24.85,tank=346,cons=34.2,top=109,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.56,grip=0.87,paint=2842547,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.37},{id="truck_12",cls="truck",name="ЗИЛ-4331",price=9441000,capacity=27.83,tank=385,cons=30.5,top=106,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.96,grip=1.15,paint=11745835,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.41},{id="truck_13",cls="truck",name="ГАЗ-3307",price=11228000,capacity=31.17,tank=454,cons=38.5,top=87,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.75,grip=1.12,paint=4877103,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.44},{id="truck_14",cls="truck",name="ГАЗ-3309",price=12625000,capacity=34.91,tank=426,cons=40.3,top=97,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.9,grip=1.01,paint=4160058,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.48},{id="truck_15",cls="truck",name="Scania R450",price=13705000,capacity=39.1,tank=207,cons=36.6,top=95,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.81,grip=1,paint=9056035,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.52},{id="truck_16",cls="truck",name="Scania G500",price=17519000,capacity=43.79,tank=478,cons=38,top=106,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.83,grip=0.98,paint=2237738,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.56},{id="truck_17",cls="truck",name="Volvo FH16",price=18960000,capacity=49.04,tank=378,cons=29.9,top=95,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.96,grip=1,paint=9056035,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.59},{id="truck_18",cls="truck",name="Volvo FMX",price=22778000,capacity=54.93,tank=499,cons=33.7,top=94,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.57,grip=0.91,paint=15263974,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.63},{id="truck_19",cls="truck",name="MAN TGX",price=27205000,capacity=61.52,tank=442,cons=34.3,top=100,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.8,grip=1.11,paint=2842547,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.67},{id="truck_20",cls="truck",name="MAN TGS",price=30921000,capacity=68.9,tank=510,cons=41.4,top=112,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.65,grip=1.02,paint=15263974,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.7},{id="truck_21",cls="truck",name="Mercedes Actros",price=36863000,capacity=77.17,tank=229,cons=29.4,top=89,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.86,grip=1.14,paint=12092939,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.74},{id="truck_22",cls="truck",name="Mercedes Arocs",price=42615000,capacity=86.43,tank=383,cons=32,top=87,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.85,grip=1.08,paint=2237738,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.78},{id="truck_23",cls="truck",name="DAF XF",price=45240000,capacity=96.8,tank=447,cons=42,top=106,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.74,grip=0.86,paint=2842547,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.81},{id="truck_24",cls="truck",name="DAF CF",price=52633000,capacity=108.42,tank=396,cons=39.4,top=89,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.78,grip=0.91,paint=12633288,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.85},{id="truck_25",cls="truck",name="Renault T480",price=61364000,capacity=121.43,tank=318,cons=30.5,top=114,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.66,grip=0.93,paint=15263974,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.89},{id="truck_26",cls="truck",name="Iveco S-Way",price=74817000,capacity=136,tank=376,cons=33.6,top=102,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.94,grip=1.03,paint=2573150,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.93},{id="truck_27",cls="truck",name="Ford F-Max",price=83871000,capacity=152.32,tank=180,cons=38.3,top=90,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.69,grip=0.93,paint=8010347,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=0.96},{id="truck_28",cls="truck",name="Shacman X3000",price=99231000,capacity=170.6,tank=421,cons=28.4,top=108,seats=2,trailer=true,len=7.6,wid=2.5,hgt=3.1,accel=0.9,grip=1.08,paint=12092939,cargoKinds={"container","boards","metal","logs","blocks","tanks","machinery","grain"},tier=1},{id="pickup_1",cls="pickup",name="Toyota Hilux",price=1146000,capacity=0.8,tank=77,cons=16.3,top=181,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.26,grip=0.93,paint=2237738,cargoKinds={"small","crates"},tier=0},{id="pickup_2",cls="pickup",name="Volkswagen Amarok",price=1267000,capacity=0.85,tank=99,cons=12.3,top=186,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.23,grip=1.03,paint=14209987,cargoKinds={"small","crates"},tier=0.04},{id="pickup_3",cls="pickup",name="Ford Ranger",price=1359000,capacity=0.9,tank=85,cons=15,top=175,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.79,grip=1.11,paint=5972787,cargoKinds={"small","crates"},tier=0.07},{id="pickup_4",cls="pickup",name="Mitsubishi L200",price=1564000,capacity=0.95,tank=87,cons=12.9,top=156,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.97,grip=0.97,paint=4160058,cargoKinds={"small","crates"},tier=0.11},{id="pickup_5",cls="pickup",name="Nissan Navara",price=1716000,capacity=1.01,tank=100,cons=14.1,top=182,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.85,grip=0.91,paint=2062970,cargoKinds={"small","crates"},tier=0.15},{id="pickup_6",cls="pickup",name="Isuzu D-Max",price=1799000,capacity=1.07,tank=105,cons=11.7,top=177,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.87,grip=1.14,paint=4877103,cargoKinds={"small","crates"},tier=0.19},{id="pickup_7",cls="pickup",name="УАЗ Пикап",price=2042000,capacity=1.13,tank=104,cons=16.8,top=173,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.27,grip=1.1,paint=8010347,cargoKinds={"small","crates"},tier=0.22},{id="pickup_8",cls="pickup",name="Sollers ST6",price=2215000,capacity=1.2,tank=98,cons=16.6,top=170,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.95,grip=0.85,paint=4160058,cargoKinds={"small","crates"},tier=0.26},{id="pickup_9",cls="pickup",name="Sollers ST8",price=2256000,capacity=1.28,tank=98,cons=15.7,top=155,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.24,grip=1.05,paint=2573150,cargoKinds={"small","crates"},tier=0.3},{id="pickup_10",cls="pickup",name="Great Wall Poer",price=2509000,capacity=1.35,tank=106,cons=16.1,top=151,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.18,grip=0.95,paint=4160058,cargoKinds={"small","crates"},tier=0.33},{id="pickup_11",cls="pickup",name="GWM King Kong",price=2988000,capacity=1.43,tank=109,cons=11.4,top=164,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.22,grip=0.99,paint=14722076,cargoKinds={"small","crates"},tier=0.37},{id="pickup_12",cls="pickup",name="JAC T6",price=3204000,capacity=1.52,tank=100,cons=15.5,top=173,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.08,grip=0.98,paint=2237738,cargoKinds={"small","crates"},tier=0.41},{id="pickup_13",cls="pickup",name="JAC T8",price=3220000,capacity=1.61,tank=85,cons=15,top=168,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.95,grip=1.09,paint=12092939,cargoKinds={"small","crates"},tier=0.44},{id="pickup_14",cls="pickup",name="Dongfeng Rich",price=3778000,capacity=1.71,tank=103,cons=16.3,top=156,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.3,grip=1.09,paint=7370880,cargoKinds={"small","crates"},tier=0.48},{id="pickup_15",cls="pickup",name="Foton Tunland",price=4120000,capacity=1.81,tank=78,cons=16.2,top=164,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.12,grip=1.12,paint=2237738,cargoKinds={"small","crates"},tier=0.52},{id="pickup_16",cls="pickup",name="Maxus T60",price=4282000,capacity=1.92,tank=100,cons=13,top=169,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.99,grip=0.94,paint=5972787,cargoKinds={"small","crates"},tier=0.56},{id="pickup_17",cls="pickup",name="LDV T60",price=4615000,capacity=2.03,tank=83,cons=13.8,top=159,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.98,grip=0.86,paint=2062970,cargoKinds={"small","crates"},tier=0.59},{id="pickup_18",cls="pickup",name="Tata Xenon",price=5352000,capacity=2.15,tank=107,cons=13,top=185,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.88,grip=0.94,paint=14722076,cargoKinds={"small","crates"},tier=0.63},{id="pickup_19",cls="pickup",name="Chevrolet Colorado",price=5780000,capacity=2.28,tank=96,cons=13.4,top=185,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.78,grip=0.88,paint=2237738,cargoKinds={"small","crates"},tier=0.67},{id="pickup_20",cls="pickup",name="GMC Canyon",price=6417000,capacity=2.42,tank=72,cons=12.5,top=152,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.02,grip=1.12,paint=4160058,cargoKinds={"small","crates"},tier=0.7},{id="pickup_21",cls="pickup",name="RAM 1500",price=6492000,capacity=2.57,tank=86,cons=15.2,top=173,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.94,grip=1.11,paint=4160058,cargoKinds={"small","crates"},tier=0.74},{id="pickup_22",cls="pickup",name="Ford F-150",price=7053000,capacity=2.72,tank=104,cons=14.3,top=190,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.01,grip=0.97,paint=4160058,cargoKinds={"small","crates"},tier=0.78},{id="pickup_23",cls="pickup",name="Toyota Tundra",price=8422000,capacity=2.88,tank=100,cons=11.8,top=156,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.1,grip=1.09,paint=5972787,cargoKinds={"small","crates"},tier=0.81},{id="pickup_24",cls="pickup",name="Nissan Titan",price=8964000,capacity=3.06,tank=71,cons=13.1,top=168,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.25,grip=1.07,paint=2573150,cargoKinds={"small","crates"},tier=0.85},{id="pickup_25",cls="pickup",name="Honda Ridgeline",price=9227000,capacity=3.24,tank=83,cons=15,top=153,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.33,grip=0.88,paint=14722076,cargoKinds={"small","crates"},tier=0.89},{id="pickup_26",cls="pickup",name="Hyundai Santa Cruz",price=10074000,capacity=3.43,tank=94,cons=16.9,top=179,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=0.98,grip=0.97,paint=2237738,cargoKinds={"small","crates"},tier=0.93},{id="pickup_27",cls="pickup",name="Kia Tasman",price=11274000,capacity=3.64,tank=87,cons=12.4,top=186,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.29,grip=1.07,paint=5972787,cargoKinds={"small","crates"},tier=0.96},{id="pickup_28",cls="pickup",name="ГАЗ Соболь 4x4",price=11812000,capacity=3.86,tank=75,cons=14.7,top=186,seats=5,trailer=true,len=5.2,wid=2,hgt=1.9,accel=1.06,grip=0.86,paint=2062970,cargoKinds={"small","crates"},tier=1},{id="gazelle_1",cls="gazelle",name="ГАЗель Next",price=926000,capacity=1.5,tank=149,cons=13.3,top=130,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.9,grip=1.02,paint=4160058,cargoKinds={"small","crates","furniture","food"},tier=0},{id="gazelle_2",cls="gazelle",name="ГАЗель Бизнес",price=990000,capacity=1.64,tank=146,cons=21.7,top=119,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.82,grip=1.05,paint=2062970,cargoKinds={"small","crates","furniture","food"},tier=0.04},{id="gazelle_3",cls="gazelle",name="ГАЗ Соболь",price=1030000,capacity=1.78,tank=150,cons=13.6,top=117,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.68,grip=1,paint=2573150,cargoKinds={"small","crates","furniture","food"},tier=0.07},{id="gazelle_4",cls="gazelle",name="ГАЗ Соболь NN",price=1259000,capacity=1.94,tank=79,cons=18.5,top=129,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.61,grip=1.07,paint=4877103,cargoKinds={"small","crates","furniture","food"},tier=0.11},{id="gazelle_5",cls="gazelle",name="ГАЗель City",price=1292000,capacity=2.12,tank=121,cons=19.6,top=133,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.76,grip=1.02,paint=12092939,cargoKinds={"small","crates","furniture","food"},tier=0.15},{id="gazelle_6",cls="gazelle",name="ГАЗель e-City",price=1413000,capacity=2.31,tank=126,cons=16.6,top=127,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.97,grip=1.14,paint=7370880,cargoKinds={"small","crates","furniture","food"},tier=0.19},{id="gazelle_7",cls="gazelle",name="УАЗ Профи",price=1630000,capacity=2.52,tank=109,cons=17.3,top=115,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.91,grip=1.07,paint=12633288,cargoKinds={"small","crates","furniture","food"},tier=0.22},{id="gazelle_8",cls="gazelle",name="УАЗ Буханка",price=1683000,capacity=2.74,tank=114,cons=20.9,top=145,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.68,grip=0.94,paint=5972787,cargoKinds={"small","crates","furniture","food"},tier=0.26},{id="gazelle_9",cls="gazelle",name="Sollers Atlant",price=1864000,capacity=2.99,tank=102,cons=20.9,top=139,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.89,grip=1.01,paint=12633288,cargoKinds={"small","crates","furniture","food"},tier=0.3},{id="gazelle_10",cls="gazelle",name="Sollers Argo",price=2159000,capacity=3.26,tank=128,cons=18.2,top=130,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.85,grip=1.06,paint=12633288,cargoKinds={"small","crates","furniture","food"},tier=0.33},{id="gazelle_11",cls="gazelle",name="Fiat Ducato",price=2400000,capacity=3.55,tank=130,cons=20.8,top=121,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.56,grip=1,paint=14722076,cargoKinds={"small","crates","furniture","food"},tier=0.37},{id="gazelle_12",cls="gazelle",name="Peugeot Boxer",price=2688000,capacity=3.87,tank=115,cons=17.9,top=130,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.59,grip=1.12,paint=12092939,cargoKinds={"small","crates","furniture","food"},tier=0.41},{id="gazelle_13",cls="gazelle",name="Citroen Jumper",price=2809000,capacity=4.22,tank=153,cons=20.2,top=126,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.79,grip=0.85,paint=12633288,cargoKinds={"small","crates","furniture","food"},tier=0.44},{id="gazelle_14",cls="gazelle",name="Mercedes Sprinter",price=3067000,capacity=4.6,tank=85,cons=13.8,top=133,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.6,grip=0.89,paint=9056035,cargoKinds={"small","crates","furniture","food"},tier=0.48},{id="gazelle_15",cls="gazelle",name="VW Transporter",price=3255000,capacity=5.01,tank=119,cons=17.4,top=118,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.98,grip=1.03,paint=2573150,cargoKinds={"small","crates","furniture","food"},tier=0.52},{id="gazelle_16",cls="gazelle",name="VW Crafter",price=3548000,capacity=5.46,tank=142,cons=16.9,top=110,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.68,grip=1.12,paint=4877103,cargoKinds={"small","crates","furniture","food"},tier=0.56},{id="gazelle_17",cls="gazelle",name="Ford Transit",price=4147000,capacity=5.96,tank=145,cons=16.5,top=129,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.85,grip=0.86,paint=15263974,cargoKinds={"small","crates","furniture","food"},tier=0.59},{id="gazelle_18",cls="gazelle",name="Hyundai H350",price=4751000,capacity=6.49,tank=87,cons=21.7,top=125,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.89,grip=1.1,paint=12092939,cargoKinds={"small","crates","furniture","food"},tier=0.63},{id="gazelle_19",cls="gazelle",name="Kia K2500",price=5086000,capacity=7.08,tank=133,cons=21.3,top=132,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.68,grip=1.13,paint=14722076,cargoKinds={"small","crates","furniture","food"},tier=0.67},{id="gazelle_20",cls="gazelle",name="Iveco Daily",price=5314000,capacity=7.71,tank=92,cons=14.7,top=137,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.58,grip=1.13,paint=14722076,cargoKinds={"small","crates","furniture","food"},tier=0.7},{id="gazelle_21",cls="gazelle",name="Renault Master",price=5915000,capacity=8.41,tank=128,cons=18.3,top=129,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.77,grip=1.12,paint=2237738,cargoKinds={"small","crates","furniture","food"},tier=0.74},{id="gazelle_22",cls="gazelle",name="Opel Movano",price=6429000,capacity=9.16,tank=104,cons=17,top=145,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.89,grip=0.91,paint=4877103,cargoKinds={"small","crates","furniture","food"},tier=0.78},{id="gazelle_23",cls="gazelle",name="JAC Sunray",price=7639000,capacity=9.99,tank=159,cons=16.7,top=125,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.65,grip=1.08,paint=14209987,cargoKinds={"small","crates","furniture","food"},tier=0.81},{id="gazelle_24",cls="gazelle",name="Dongfeng Captain T5",price=7604000,capacity=10.89,tank=93,cons=21.7,top=123,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.66,grip=0.86,paint=2237738,cargoKinds={"small","crates","furniture","food"},tier=0.85},{id="gazelle_25",cls="gazelle",name="Foton Toano",price=9070000,capacity=11.87,tank=85,cons=17.2,top=116,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.94,grip=0.92,paint=15263974,cargoKinds={"small","crates","furniture","food"},tier=0.89},{id="gazelle_26",cls="gazelle",name="ГАЗ CityMax",price=9402000,capacity=12.93,tank=101,cons=14.4,top=145,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.73,grip=1.05,paint=5972787,cargoKinds={"small","crates","furniture","food"},tier=0.93},{id="gazelle_27",cls="gazelle",name="Луидор 2250",price=11349000,capacity=14.1,tank=149,cons=16,top=128,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.77,grip=1.01,paint=15263974,cargoKinds={"small","crates","furniture","food"},tier=0.96},{id="gazelle_28",cls="gazelle",name="Богдан 6317",price=12053000,capacity=15.37,tank=116,cons=16.5,top=127,seats=2,trailer=true,len=5.8,wid=2,hgt=2.6,accel=0.57,grip=0.91,paint=4160058,cargoKinds={"small","crates","furniture","food"},tier=1},{id="car_1",cls="car",name="Лада Гранта",price=523000,capacity=0.35,tank=70,cons=7.3,top=166,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.14,grip=0.93,paint=8010347,cargoKinds={"none"},tier=0},{id="car_2",cls="car",name="Лада Веста",price=592000,capacity=0.37,tank=61,cons=11.4,top=229,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.15,grip=0.88,paint=5972787,cargoKinds={"none"},tier=0.04},{id="car_3",cls="car",name="Лада Нива Legend",price=664000,capacity=0.4,tank=54,cons=12.3,top=161,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.78,grip=1.12,paint=2573150,cargoKinds={"none"},tier=0.07},{id="car_4",cls="car",name="Лада Нива Travel",price=785000,capacity=0.43,tank=68,cons=11.5,top=227,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.85,grip=1.04,paint=5972787,cargoKinds={"none"},tier=0.11},{id="car_5",cls="car",name="УАЗ Патриот",price=867000,capacity=0.46,tank=65,cons=7.4,top=203,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.98,grip=1,paint=2842547,cargoKinds={"none"},tier=0.15},{id="car_6",cls="car",name="УАЗ Хантер",price=955000,capacity=0.49,tank=71,cons=10.4,top=219,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.2,grip=1.1,paint=14722076,cargoKinds={"none"},tier=0.19},{id="car_7",cls="car",name="Kia Rio",price=1096000,capacity=0.53,tank=60,cons=12.3,top=225,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.27,grip=1.06,paint=2237738,cargoKinds={"none"},tier=0.22},{id="car_8",cls="car",name="Hyundai Solaris",price=1199000,capacity=0.56,tank=61,cons=8.2,top=194,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.02,grip=1.09,paint=2573150,cargoKinds={"none"},tier=0.26},{id="car_9",cls="car",name="Volkswagen Polo",price=1421000,capacity=0.6,tank=62,cons=10.6,top=190,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.82,grip=0.88,paint=2573150,cargoKinds={"none"},tier=0.3},{id="car_10",cls="car",name="Skoda Rapid",price=1502000,capacity=0.64,tank=49,cons=11.3,top=229,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.18,grip=0.99,paint=12633288,cargoKinds={"none"},tier=0.33},{id="car_11",cls="car",name="Skoda Octavia",price=1752000,capacity=0.69,tank=50,cons=7.7,top=205,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.02,grip=0.87,paint=5972787,cargoKinds={"none"},tier=0.37},{id="car_12",cls="car",name="Toyota Camry",price=1937000,capacity=0.74,tank=67,cons=9.8,top=163,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.9,grip=0.9,paint=5972787,cargoKinds={"none"},tier=0.41},{id="car_13",cls="car",name="Toyota Corolla",price=2021000,capacity=0.79,tank=51,cons=7.9,top=224,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.99,grip=0.9,paint=2573150,cargoKinds={"none"},tier=0.44},{id="car_14",cls="car",name="Honda Civic",price=2388000,capacity=0.84,tank=72,cons=7.2,top=175,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.18,grip=1.13,paint=8010347,cargoKinds={"none"},tier=0.48},{id="car_15",cls="car",name="Mazda 6",price=2615000,capacity=0.9,tank=47,cons=7.8,top=162,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.89,grip=1.11,paint=12633288,cargoKinds={"none"},tier=0.52},{id="car_16",cls="car",name="Nissan Qashqai",price=3191000,capacity=0.97,tank=61,cons=7.5,top=173,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.31,grip=0.89,paint=15263974,cargoKinds={"none"},tier=0.56},{id="car_17",cls="car",name="Mitsubishi Outlander",price=3474000,capacity=1.03,tank=62,cons=12.2,top=195,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.91,grip=0.99,paint=15263974,cargoKinds={"none"},tier=0.59},{id="car_18",cls="car",name="Renault Duster",price=3738000,capacity=1.11,tank=49,cons=9.8,top=177,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.12,grip=1.14,paint=2573150,cargoKinds={"none"},tier=0.63},{id="car_19",cls="car",name="Renault Arkana",price=4285000,capacity=1.18,tank=61,cons=7.3,top=165,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.76,grip=0.9,paint=4877103,cargoKinds={"none"},tier=0.67},{id="car_20",cls="car",name="Hyundai Creta",price=5002000,capacity=1.27,tank=61,cons=10.4,top=183,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.25,grip=0.94,paint=12092939,cargoKinds={"none"},tier=0.7},{id="car_21",cls="car",name="Kia Sportage",price=5354000,capacity=1.35,tank=59,cons=10.7,top=203,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.01,grip=0.99,paint=12633288,cargoKinds={"none"},tier=0.74},{id="car_22",cls="car",name="Volkswagen Tiguan",price=6023000,capacity=1.45,tank=57,cons=12.6,top=211,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.89,grip=0.9,paint=11745835,cargoKinds={"none"},tier=0.78},{id="car_23",cls="car",name="BMW 3 серии",price=6763000,capacity=1.55,tank=59,cons=11.5,top=214,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.87,grip=1.15,paint=2062970,cargoKinds={"none"},tier=0.81},{id="car_24",cls="car",name="Mercedes C-Класс",price=7336000,capacity=1.66,tank=65,cons=12.8,top=225,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.26,grip=0.9,paint=14209987,cargoKinds={"none"},tier=0.85},{id="car_25",cls="car",name="Audi A4",price=7948000,capacity=1.78,tank=49,cons=12.5,top=209,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.85,grip=0.96,paint=7370880,cargoKinds={"none"},tier=0.89},{id="car_26",cls="car",name="Ford Focus",price=9259000,capacity=1.9,tank=48,cons=7.3,top=167,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.95,grip=1,paint=5972787,cargoKinds={"none"},tier=0.93},{id="car_27",cls="car",name="Geely Coolray",price=10388000,capacity=2.03,tank=55,cons=8.9,top=212,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=1.27,grip=0.97,paint=7370880,cargoKinds={"none"},tier=0.96},{id="car_28",cls="car",name="Haval Jolion",price=12296000,capacity=2.17,tank=75,cons=10.1,top=169,seats=5,trailer=false,len=4.5,wid=1.8,hgt=1.5,accel=0.76,grip=1,paint=2062970,cargoKinds={"none"},tier=1}},citizens={{id="cit_1",name="Артём Михайлов",female=false,role="Водитель",skin=7029795,hairColor=13215850,hairStyle="cap",shirt=4160058,pants=2832981,shoes=2826520,hat="none",height=1.014,homeCity="volzhsk"},{id="cit_2",name="Мария Степанова",female=true,role="Пилот",skin=13011043,hairColor=12105912,hairStyle="bun",shirt=2062970,pants=5917242,shoes=2826520,hat="none",height=1.053,homeCity="kamensk"},{id="cit_3",name="Сергей Лебедев",female=false,role="Продавец",skin=15911328,hairColor=9071429,hairStyle="cap",shirt=14711609,pants=4147770,shoes=2826520,hat="cap",height=0.999,homeCity="zavodsk"},{id="cit_4",name="Ольга Васильева",female=true,role="Полицейский",skin=16767916,hairColor=5913122,hairStyle="hair",shirt=2573150,pants=7370880,shoes=2826520,hat="cap",height=1.027,homeCity="lesogorsk"},{id="cit_5",name="Михаил Соколов",female=false,role="Строитель",skin=16767916,hairColor=14172971,hairStyle="hair",shirt=14722076,pants=5917242,shoes=2826520,hat="hardhat",height=1.02,homeCity="port"},{id="cit_6",name="Наталья Новикова",female=true,role="Портовый рабочий",skin=15911328,hairColor=2237738,hairStyle="bun",shirt=14711609,pants=2237738,shoes=2826520,hat="hardhat",height=0.94,homeCity="airport"},{id="cit_7",name="Николай Николаев",female=false,role="Диспетчер",skin=14724228,hairColor=12105912,hairStyle="cap",shirt=8010347,pants=5917242,shoes=2826520,hat="hardhat",height=0.978,homeCity="volzhsk"},{id="cit_8",name="Екатерина Степанова",female=true,role="Полицейский",skin=13011043,hairColor=2826520,hairStyle="bun",shirt=2573150,pants=4147770,shoes=2826520,hat="cap",height=1.037,homeCity="kamensk"},{id="cit_9",name="Владимир Андреев",female=false,role="Полицейский",skin=10249796,hairColor=2826520,hairStyle="bun",shirt=2573150,pants=7370880,shoes=2826520,hat="cap",height=1.019,homeCity="zavodsk"},{id="cit_10",name="Светлана Новикова",female=true,role="Строитель",skin=14724228,hairColor=2826520,hairStyle="hair",shirt=2062970,pants=5917242,shoes=2826520,hat="hardhat",height=1.024,homeCity="lesogorsk"},{id="cit_11",name="Олег Смирнов",female=false,role="Пилот",skin=7029795,hairColor=13215850,hairStyle="bald",shirt=8010347,pants=9075304,shoes=2826520,hat="none",height=1.058,homeCity="port"},{id="cit_12",name="Анастасия Андреева",female=true,role="Полицейский",skin=16767916,hairColor=2237738,hairStyle="hair",shirt=2573150,pants=9075304,shoes=2826520,hat="cap",height=0.943,homeCity="airport"},{id="cit_13",name="Григорий Соколов",female=false,role="Диспетчер",skin=16767916,hairColor=2826520,hairStyle="bald",shirt=15263974,pants=2237738,shoes=2826520,hat="none",height=0.988,homeCity="volzhsk"},{id="cit_14",name="Ксения Кузнецова",female=true,role="Строитель",skin=16767916,hairColor=2237738,hairStyle="bun",shirt=14711609,pants=2832981,shoes=2826520,hat="hardhat",height=0.978,homeCity="kamensk"},{id="cit_15",name="Вадим Алексеев",female=false,role="Механик",skin=10249796,hairColor=12105912,hairStyle="bun",shirt=2842547,pants=9075304,shoes=2826520,hat="cap",height=0.952,homeCity="zavodsk"},{id="cit_16",name="Алина Морозова",female=true,role="Продавец",skin=7029795,hairColor=12105912,hairStyle="hair",shirt=7370880,pants=7370880,shoes=2826520,hat="helmet",height=0.989,homeCity="lesogorsk"},{id="cit_17",name="Роман Павлов",female=false,role="Портовый рабочий",skin=14724228,hairColor=2826520,hairStyle="bald",shirt=8010347,pants=9075304,shoes=2826520,hat="hardhat",height=1.066,homeCity="port"},{id="cit_18",name="Галина Николаева",female=true,role="Водитель",skin=15911328,hairColor=12105912,hairStyle="hair",shirt=4160058,pants=5917242,shoes=2826520,hat="hardhat",height=0.989,homeCity="airport"},{id="cit_19",name="Тимур Попов",female=false,role="Строитель",skin=10249796,hairColor=13215850,hairStyle="hardhat",shirt=7370880,pants=2237738,shoes=2826520,hat="hardhat",height=1.016,homeCity="volzhsk"},{id="cit_20",name="Валентина Андреева",female=true,role="Полицейский",skin=13011043,hairColor=14172971,hairStyle="bun",shirt=2573150,pants=2237738,shoes=2826520,hat="cap",height=0.992,homeCity="kamensk"},{id="cit_21",name="Марат Алексеев",female=false,role="Диспетчер",skin=10249796,hairColor=2237738,hairStyle="hair",shirt=15263974,pants=9075304,shoes=2826520,hat="none",height=0.957,homeCity="zavodsk"},{id="cit_22",name="Тамара Орлова",female=true,role="Житель",skin=15911328,hairColor=14172971,hairStyle="hair",shirt=8010347,pants=7370880,shoes=2826520,hat="cap",height=0.949,homeCity="lesogorsk"},{id="cit_23",name="Геннадий Кузнецов",female=false,role="Строитель",skin=16767916,hairColor=13215850,hairStyle="bald",shirt=2062970,pants=2237738,shoes=2826520,hat="hardhat",height=1.043,homeCity="port"},{id="cit_24",name="Юлия Смирнова",female=true,role="Пилот",skin=16767916,hairColor=2826520,hairStyle="hair",shirt=15263974,pants=4147770,shoes=2826520,hat="none",height=0.942,homeCity="airport"},{id="cit_25",name="Артём Соколов",female=false,role="Грузчик",skin=16767916,hairColor=12105912,hairStyle="cap",shirt=14711609,pants=2832981,shoes=2826520,hat="none",height=1.005,homeCity="volzhsk"},{id="cit_26",name="Мария Лебедева",female=true,role="Портовый рабочий",skin=10249796,hairColor=9071429,hairStyle="hair",shirt=14711609,pants=2237738,shoes=2826520,hat="hardhat",height=1.07,homeCity="kamensk"},{id="cit_27",name="Сергей Смирнов",female=false,role="Продавец",skin=13011043,hairColor=13215850,hairStyle="cap",shirt=11745835,pants=7370880,shoes=2826520,hat="none",height=0.961,homeCity="zavodsk"},{id="cit_28",name="Ольга Михайлова",female=true,role="Полицейский",skin=7029795,hairColor=5913122,hairStyle="hair",shirt=14722076,pants=2237738,shoes=2826520,hat="cap",height=0.98,homeCity="lesogorsk"},{id="cit_29",name="Михаил Егоров",female=false,role="Строитель",skin=10249796,hairColor=9071429,hairStyle="bald",shirt=14722076,pants=5917242,shoes=2826520,hat="hardhat",height=1.029,homeCity="port"},{id="cit_30",name="Наталья Смирнова",female=true,role="Грузчик",skin=15911328,hairColor=2826520,hairStyle="bun",shirt=14711609,pants=2237738,shoes=2826520,hat="none",height=0.961,homeCity="airport"},{id="cit_31",name="Николай Николаев",female=false,role="Строитель",skin=15911328,hairColor=14172971,hairStyle="bun",shirt=14722076,pants=4147770,shoes=2826520,hat="hardhat",height=0.995,homeCity="volzhsk"},{id="cit_32",name="Екатерина Захарова",female=true,role="Строитель",skin=10249796,hairColor=13215850,hairStyle="bun",shirt=14722076,pants=7370880,shoes=2826520,hat="hardhat",height=1.015,homeCity="kamensk"},{id="cit_33",name="Владимир Попов",female=false,role="Полицейский",skin=16767916,hairColor=13215850,hairStyle="bun",shirt=2573150,pants=2237738,shoes=2826520,hat="cap",height=0.952,homeCity="zavodsk"},{id="cit_34",name="Светлана Фёдорова",female=true,role="Портовый рабочий",skin=16767916,hairColor=2237738,hairStyle="hair",shirt=14722076,pants=4147770,shoes=2826520,hat="hardhat",height=1.037,homeCity="lesogorsk"},{id="cit_35",name="Олег Захаров",female=false,role="Диспетчер",skin=13011043,hairColor=12105912,hairStyle="bald",shirt=15263974,pants=5917242,shoes=2826520,hat="none",height=1.036,homeCity="port"},{id="cit_36",name="Анастасия Иванова",female=true,role="Полицейский",skin=7029795,hairColor=12105912,hairStyle="bun",shirt=2573150,pants=2832981,shoes=2826520,hat="cap",height=0.978,homeCity="airport"},{id="cit_37",name="Григорий Семёнов",female=false,role="Водитель",skin=10249796,hairColor=5913122,hairStyle="hardhat",shirt=4160058,pants=2237738,shoes=2826520,hat="cap",height=1.054,homeCity="volzhsk"},{id="cit_38",name="Ксения Васильева",female=true,role="Пилот",skin=16767916,hairColor=2826520,hairStyle="hair",shirt=11745835,pants=2237738,shoes=2826520,hat="cap",height=0.974,homeCity="kamensk"},{id="cit_39",name="Вадим Новиков",female=false,role="Портовый рабочий",skin=14724228,hairColor=5913122,hairStyle="bun",shirt=14711609,pants=2237738,shoes=2826520,hat="hardhat",height=1.015,homeCity="zavodsk"},{id="cit_40",name="Алина Захарова",female=true,role="Пилот",skin=16767916,hairColor=9071429,hairStyle="bun",shirt=7370880,pants=4147770,shoes=2826520,hat="helmet",height=1.004,homeCity="lesogorsk"},{id="cit_41",name="Роман Орлов",female=false,role="Строитель",skin=7029795,hairColor=12105912,hairStyle="bald",shirt=14722076,pants=9075304,shoes=2826520,hat="hardhat",height=1.041,homeCity="port"},{id="cit_42",name="Галина Петрова",female=true,role="Диспетчер",skin=14724228,hairColor=5913122,hairStyle="hair",shirt=15263974,pants=2237738,shoes=2826520,hat="cap",height=0.947,homeCity="airport"},{id="cit_43",name="Тимур Новиков",female=false,role="Диспетчер",skin=7029795,hairColor=5913122,hairStyle="cap",shirt=15263974,pants=4147770,shoes=2826520,hat="cap",height=1.026,homeCity="volzhsk"},{id="cit_44",name="Валентина Захарова",female=true,role="Полицейский",skin=10249796,hairColor=12105912,hairStyle="hair",shirt=7370880,pants=5917242,shoes=2826520,hat="cap",height=1.065,homeCity="kamensk"},{id="cit_45",name="Марат Орлов",female=false,role="Полицейский",skin=10249796,hairColor=2826520,hairStyle="hair",shirt=2573150,pants=7370880,shoes=2826520,hat="cap",height=1.017,homeCity="zavodsk"},{id="cit_46",name="Тамара Алексеева",female=true,role="Грузчик",skin=7029795,hairColor=12105912,hairStyle="hair",shirt=14711609,pants=9075304,shoes=2826520,hat="cap",height=1.064,homeCity="lesogorsk"},{id="cit_47",name="Геннадий Андреев",female=false,role="Водитель",skin=16767916,hairColor=9071429,hairStyle="bun",shirt=11745835,pants=2832981,shoes=2826520,hat="helmet",height=0.944,homeCity="port"},{id="cit_48",name="Юлия Орлова",female=true,role="Грузчик",skin=14724228,hairColor=2826520,hairStyle="hair",shirt=14711609,pants=2832981,shoes=2826520,hat="hardhat",height=0.945,homeCity="airport"}},cargo={{id="cont20",name="Контейнер 20 футов",kind="container",mass=12,payKm=95,color=13062444,classes={"truck"}},{id="cont40",name="Контейнер 40 футов",kind="container",mass=24,payKm=170,color=2842547,classes={"truck"}},{id="crates",name="Ящики с оборудованием",kind="crates",mass=2.5,payKm=60,color=13148517,classes={"truck","gazelle","pickup"}},{id="barrels",name="Бочки с маслом",kind="barrels",mass=4,payKm=72,color=7370880,classes={"truck","gazelle"}},{id="pipes",name="Трубы стальные",kind="pipes",mass=9,payKm=88,color=10134961,classes={"truck"}},{id="logs",name="Лес-кругляк",kind="logs",mass=14,payKm=92,color=9071429,classes={"truck"}},{id="blocks",name="Бетонные блоки",kind="blocks",mass=10,payKm=80,color=12106944,classes={"truck","gazelle"}},{id="boards",name="Доски и пиломатериалы",kind="boards",mass=6,payKm=70,color=14200952,classes={"truck","gazelle","pickup"}},{id="furniture",name="Мебель для магазинов",kind="furniture",mass=1.8,payKm=66,color=11105359,classes={"gazelle","truck","pickup"}},{id="tank",name="Цистерна с химикатами",kind="tanks",mass=18,payKm=130,color=14722076,classes={"truck"}},{id="carcargo",name="Автомобиль на автовозе",kind="car",mass=1.6,payKm=110,color=11745835,classes={"truck"}},{id="grain",name="Зерно в бункере",kind="grain",mass=16,payKm=84,color=14927992,classes={"truck"}},{id="electronics",name="Электроника и серверы",kind="electronics",mass=1.2,payKm=140,color=3820122,classes={"gazelle","truck"}},{id="food",name="Продукты питания",kind="food",mass=3,payKm=64,color=8368233,classes={"gazelle","truck"}},{id="metal",name="Рулоны металла",kind="metal",mass=15,payKm=98,color=9411237,classes={"truck"}},{id="tires",name="Шины и диски",kind="tires",mass=2,payKm=58,color=2829102,classes={"gazelle","pickup","truck"}},{id="glass",name="Стекло и витражи",kind="glass",mass=3.5,payKm=96,color=11065576,classes={"truck","gazelle"}},{id="fuel",name="Топливо (бензовоз)",kind="fuel",mass=20,payKm=150,color=14172971,classes={"truck"}},{id="concrete",name="Бетонные плиты",kind="concrete",mass=13,payKm=86,color=12896460,classes={"truck"}},{id="machine",name="Станки и оборудование",kind="machinery",mass=8,payKm=104,color=5925754,classes={"truck"}}},cargoKinds={"container","crates","barrels","pipes","logs","blocks","boards","furniture","tanks","car","grain","electronics","food","metal","tires","glass","fuel","concrete","machinery","small"},trailers={{id="tr_flat",name="Бортовой прицеп",cap=10,price=320000,len=6.5,kinds={"container","boards","concrete","blocks"},color=7370880},{id="tr_tent",name="Тентованный",cap=12,price=450000,len=7,kinds={"crates","furniture","food","electronics"},color=2842547},{id="tr_fridge",name="Рефрижератор",cap=11,price=780000,len=7,kinds={"food","glass"},color=15265006},{id="tr_tank",name="Цистерна",cap=18,price=690000,len=6.8,kinds={"fuel","tanks"},color=12633288},{id="tr_cont",name="Контейнерная площадка",cap=24,price=380000,len=7.4,kinds={"container"},color=9056035},{id="tr_logs",name="Лесовоз с роспуском",cap=15,price=520000,len=7.2,kinds={"logs","boards"},color=4160058},{id="tr_car",name="Автовоз двухъярусный",cap=4,price=890000,len=8,kinds={"car"},color=14209987},{id="tr_lowbed",name="Низкорамный трал",cap=30,price=1250000,len=8.4,kinds={"machinery","metal","concrete"},color=2237738},{id="tr_dump",name="Самосвальный",cap=14,price=610000,len=6.6,kinds={"grain","blocks","concrete"},color=14722076},{id="tr_grain",name="Зерновоз",cap=17,price=540000,len=7,kinds={"grain"},color=14927992},{id="tr_panel",name="Панелевоз",cap=9,price=470000,len=7.6,kinds={"concrete","glass"},color=10134961},{id="tr_pipes",name="Трубовоз",cap=12,price=430000,len=7.8,kinds={"pipes","logs"},color=5925754}},wheels={{id="wh_steel15",name="Штампы R15 (зима)",size=15,grip=0.95,speed=0.95,price=18000,color=9080726,rim="steel"},{id="wh_steel16",name="Штампы R16",size=16,grip=1,speed=1,price=24000,color=10133672,rim="steel"},{id="wh_alloy16",name="Литьё R16 «Пять спиц»",size=16,grip=1.05,speed=1.03,price=46000,color=13159634,rim="alloy"},{id="wh_alloy17",name="Литьё R17 «Звезда»",size=17,grip=1.08,speed=1.06,price=62000,color=14212578,rim="alloy"},{id="wh_sport18",name="Ковка R18 Sport",size=18,grip=1.12,speed=1.1,price=98000,color=15250522,rim="forged"},{id="wh_mud31",name="Грязь 31\" M/T",size=17,grip=1.18,speed=0.94,price=72000,color=3817285,rim="steel"},{id="wh_at33",name="Вездеход 33\" A/T",size=18,grip=1.15,speed=0.98,price=104000,color=2830132,rim="alloy"},{id="wh_cargo17",name="Груз R17.5 усиленные",size=17,grip=1.02,speed=0.97,price=54000,color=7041400,rim="steel"},{id="wh_cargo19",name="Груз R19.5 евро",size=19,grip=1.06,speed=1,price=78000,color=8225932,rim="steel"},{id="wh_low19",name="Низкопрофиль R19",size=19,grip=1.1,speed=1.08,price=116000,color=12107976,rim="forged"},{id="wh_beadlock",name="Бедлок R17 Off-road",size=17,grip=1.16,speed=0.96,price=132000,color=14172971,rim="forged"},{id="wh_chrome20",name="Хром R20 «Люкс»",size=20,grip=1.07,speed=1.07,price=158000,color=15922422,rim="chrome"}},accessories={{id="ac_bullbar",name="Кенгурятник",price=28000,effect="+прочность, −урон при ударах",stat="armor",val=0.25},{id="ac_winch",name="Электрическая лебёдка",price=34000,effect="Не застрять в грязи",stat="grip",val=0.1},{id="ac_hitch",name="Фаркоп и розетка",price=16000,effect="Буксировка прицепов",stat="trailer",val=1},{id="ac_rack",name="Дуги на кузов",price=22000,effect="Крепление длинномеров",stat="cap",val=0.05},{id="ac_roofbox",name="Бокс на крышу 480 л",price=38000,effect="+место для мелочей",stat="cap",val=0.08},{id="ac_beacon",name="Мигалка-маячок",price=12000,effect="Видно в потоке и ночью",stat="vis",val=1},{id="ac_mudflaps",name="Брызговики и подножки",price=9000,effect="Меньше грязи, чище кузов",stat="armor",val=0.08},{id="ac_tank",name="Доп. бак 120 л",price=56000,effect="+120 л к запасу хода",stat="tank",val=120},{id="ac_snorkel",name="Шноркель",price=18000,effect="Броды до 0,8 м",stat="grip",val=0.06},{id="ac_spoiler",name="Спойлер и обвес",price=64000,effect="Прижимная сила на скорости",stat="speed",val=0.04},{id="ac_ladder",name="Лестница на борт",price=14000,effect="Быстрая погрузка-разгрузка",stat="load",val=0.15},{id="ac_fridge",name="Автохолодильник",price=26000,effect="Свежие продукты — выше оплата",stat="pay",val=0.08},{id="ac_nav",name="Навигатор с трафиком",price=21000,effect="Подсказки маршрута",stat="pay",val=0.04},{id="ac_soundsys",name="Аудиосистема 2000 Вт",price=48000,effect="Настроение водителя +",stat="rep",val=0.03},{id="ac_decals",name="Наклейки и брендинг",price=15000,effect="Узнаваемость компании",stat="rep",val=0.05},{id="ac_lights",name="Доп. фары на дуге",price=30000,effect="Свет ночью дальше",stat="vis",val=1}},office={{level=0,name="Палатка и стол",cost=0,slots=1,payBonus=0,maxKm=900,desc="Старт: один грузовичок и мобильный телефон."},{level=1,name="Контейнер-офис",cost=120000,slots=2,payBonus=0.05,maxKm=1400,desc="Тепло, свет и второй гаражный бокс."},{level=2,name="Офис с диспетчерской",cost=450000,slots=4,payBonus=0.1,maxKm=2000,desc="Диспетчеры дают заказы дороже и дальше."},{level=3,name="Свой гараж и СТО",cost=1400000,slots=7,payBonus=0.16,maxKm=2600,desc="Ремонт дешевле на 30%, стоянка на 7 машин."},{level=4,name="Логистический центр",cost=4200000,slots=12,payBonus=0.24,maxKm=3400,desc="Склад, мойка и контракты с заводами."},{level=5,name="Штаб-квартира компании",cost=11000000,slots=20,payBonus=0.35,maxKm=9999,desc="Вертолётная площадка и вся карта к вашим услугам."}},cities={{id="volzhsk",name="Волжск",x=0,z=700,home=true,color=15906116,blurb="Домашний город: офис, гараж и салон компании"},{id="kamensk",name="Каменск",x=-1050,z=-100,color=8368233,blurb="Райцентр и зерновой терминал"},{id="zavodsk",name="Заводск",x=1050,z=-500,color=10134961,blurb="Металлургический и машиностроительный заводы"},{id="lesogorsk",name="Лесогорск",x=-600,z=-1150,color=4160058,blurb="Лесопилки и пилорамы среди тайги"},{id="port",name="Речной Порт",x=950,z=850,color=2850739,blurb="Причалы, контейнеры и краны на Волге"},{id="airport",name="Аэропорт «Южный»",x=150,z=-1250,color=14209987,blurb="Грузовые терминалы и авиапочта"}},roads={{"volzhsk","kamensk"},{"volzhsk","zavodsk"},{"volzhsk","port"},{"volzhsk","airport"},{"kamensk","lesogorsk"},{"kamensk","airport"},{"zavodsk","airport"},{"zavodsk","port"},{"lesogorsk","airport"},{"airport","port"}},tuning={startMoney=25000,starterVehicleId="gazelle_1",fuelPricePerLitre=58,repairPerDamage=900,loadTimeSec=2.5,onlineSimDrivers=6}}
Catalog.vehiclesById = {}
for _, v in ipairs(Catalog.vehicles) do Catalog.vehiclesById[v.id] = v end
Catalog.wheelsById = {}
for _, w in ipairs(Catalog.wheels) do Catalog.wheelsById[w.id] = w end
Catalog.citiesById = {}
for _, c in ipairs(Catalog.cities) do Catalog.citiesById[c.id] = c end
return Catalog

]==========]
local BUILDER_SRC = [==========[
-- Builder: строит весь мир «Транспортного Тайкуна» в Roblox.
-- Модель игры та же, что в браузерной версии (data.js -> Catalog):
-- карта 6 городовscale studs = метры * 3.4, выставка техники ОТДЕЛЬНО
-- от карты (112 машин, 48 граждан R15, грузы, прицепы, колёса, аксессуары),
-- надстройки GameServer добавляют заказы/магазины/деньги.
local Catalog = require(game:GetService("ReplicatedStorage"):WaitForChild("TT_Shared"):WaitForChild("Catalog")) -- TT_REQUIRE_CATALOG

local Builder = {}
local S = 3.4 -- 1 метр (юнит браузерной карты) = 3.4 студий
local function U(x) return x * S end
local WS = game:GetService("Workspace")
local SSS = game:GetService("ServerScriptService")
local RS = game:GetService("ReplicatedStorage")

local function colr(hex)
	hex = tonumber(hex) or 0xffffff
	return Color3.fromRGB(bit32.extract(hex, 16, 8), bit32.extract(hex, 8, 8), bit32.extract(hex, 0, 8))
end
Builder.colr = colr

local function part(parent, name, size, cf, hex, material, opts)
	opts = opts or {}
	if opts.rot then cf = cf * opts.rot end
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cf
	p.Color = colr(hex)
	p.Material = material or Enum.Material.SmoothPlastic
	if opts.shape then p.Shape = opts.shape end
	p.Anchored = opts.anchored or false
	p.CanCollide = opts.collide ~= false
	p.CanQuery = opts.canQuery ~= false
	p.CanTouch = opts.touch or false
	p.Transparency = opts.transparency or 0
	p.Massless = opts.massless or false
	p.Parent = parent
	return p
end
local function box(parent, name, sx, sy, sz, x, y, z, hex, material, opts) -- размеры и позиция уже в студиях
	return part(parent, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, material, opts)
end
local function weld(rootPart, p)
	local w = Instance.new("WeldConstraint")
	w.Part0 = rootPart; w.Part1 = p; w.Parent = p
	return w
end
-- Motor6D с честной точкой вращения: jointCF — CFrame шарнира в пространстве модели
local function joint(name, p0, p1, jointCF)
	local j = Instance.new("Motor6D")
	j.Name = name; j.Part0 = p0; j.Part1 = p1
	j.C0 = p0.CFrame:Inverse() * jointCF
	j.C1 = p1.CFrame:Inverse() * jointCF
	j.Parent = p0
	return j
end
local function billboard(parentPart, text, wScale, hScale, textColor, yOff)
	local gui = Instance.new("BillboardGui")
	gui.Name = "Label"
	gui.Size = UDim2.fromScale(wScale, hScale)
	gui.StudsOffset = Vector3.new(0, yOff or 0, 0)
	gui.AlwaysOnTop = false
	gui.MaxDistance = 900
	local lbl = Instance.new("TextLabel")
	lbl.Size = UDim2.fromScale(1, 1)
	lbl.BackgroundTransparency = 0.45
	lbl.BackgroundColor3 = Color3.fromRGB(10, 16, 22)
	lbl.TextColor3 = textColor or Color3.new(1, 1, 1)
	lbl.Text = text
	lbl.Font = Enum.Font.GothamBold
	lbl.TextScaled = true
	lbl.TextStrokeTransparency = 0.4
	lbl.Parent = gui
	gui.Parent = parentPart
	return gui
end
local function findTemplate(name)
	local folder = SSS:FindFirstChild("TT_Templates")
	if folder then
		local t = folder:FindFirstChild(name)
		if t then return t end
	end
	local found = SSS:FindFirstChild(name, true)
	return found
end
local warnedTpl = {}
local function cloneTemplate(name, model)
	local t = findTemplate(name)
	if t then
		local c = t:Clone()
		c.Parent = model
		return c
	end
	if not warnedTpl[name] then
		warnedTpl[name] = true
		warn("[TT] Нет шаблона " .. name .. " в ServerScriptService/TT_Templates — используйте Rojo-проект или BUILD_IN_STUDIO.lua")
	end
	return nil
end
local function anchorAll(model)
	for _, d in ipairs(model:GetDescendants()) do
		if d:IsA("BasePart") then d.Anchored = true end
	end
end

-- Поставить модель на землю (groundY — высота поверхности, напр. верх подиума),
-- низ модели считается по bounding box. Модель ещё не в Workspace, стоит в origin.
function Builder.PivotOnGround(model, pos, rotY, groundY)
	local cf, sz = model:GetBoundingBox()
	local minY = cf.Position.Y - sz.Y / 2
	local off = model:GetPivot():Inverse() * cf
	local cf2 = CFrame.new(pos.X, cf.Position.Y + ((groundY or 0) - minY), pos.Z) * CFrame.Angles(0, rotY or 0, 0)
	model:PivotTo(cf2 * off:Inverse())
end

local CITIES = {}
for _, c in ipairs(Catalog.cities) do CITIES[c.id] = c end
local function cityPos(city) return Vector3.new(city.x * S, 0, city.z * S) end
Builder.cityPos = cityPos
Builder.Cities = CITIES
Builder.CityZones = {} -- [cityId] = Part зоны склада
Builder.GasZones = {} -- {Part}
Builder.RepairZones = {}
Builder.Plots = {} -- {pos=Vector3, slots={Vector3}}
Builder.DEPOT_CENTER = Vector3.new(-1080 * S, 0, 1180 * S)

-- ============================================================
-- МАШИНА (витринная anchored либо ездимая с VehicleDrive)
-- Модель повёрнута носом в -Z (как смотрит VehicleSeat).
-- ============================================================
function Builder.BuildVehicle(spec, opts)
	opts = opts or {}
	local driveable = opts.driveable or false
	local paint = opts.paint or spec.paint
	local wheelSpec = opts.wheelsId and Catalog.wheelsById and Catalog.wheelsById[opts.wheelsId] or nil
	if not wheelSpec and opts.wheelsId then
		for _, w in ipairs(Catalog.wheels) do if w.id == opts.wheelsId then wheelSpec = w end end
	end
	local acc = {}
	for _, id in ipairs(opts.accessories or {}) do acc[id] = true end

	local model = Instance.new("Model")
	model.Name = spec.id
	local L, W = U(spec.len), U(spec.wid)
	local rU = wheelSpec and math.clamp(0.22 + wheelSpec.size * 0.016, 0.34, 0.64) or (spec.cls == "truck" and 0.55 or (spec.cls == "gazelle" and 0.42 or 0.37))
	local r = U(rU)
	local tw = U(spec.cls == "truck" and 0.42 or 0.3)
	local rimHex = wheelSpec and wheelSpec.color or 0x9aa0a8
	local axleF = -(L / 2 - (L * 0.2 + U(0.7)))
	local axleR = (L / 2 - (L * 0.24 + U(0.7)))

	-- шасси — корень сборки
	local chassis = part(model, "Chassis", Vector3.new(W * 0.86, U(0.5), L * 0.98),
		CFrame.new(0, U(rU + 0.28), 0), 0x2b2f34, Enum.Material.Metal)

	-- колёса: передние — на рулевых шарнирах Steer*, все — на Spin*
	local function addWheel(name, x, z, front)
		local cf = CFrame.new(x, r, z)
		local wheel = part(model, "Wheel" .. name, Vector3.new(tw, r * 2, r * 2), cf,
			0x17181a, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder })
		local rim = part(model, "Rim" .. name, Vector3.new(tw + U(0.07), r * 1.1, r * 1.1), cf,
			rimHex, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(wheel, rim)
		local hub = part(model, "Hub" .. name, Vector3.new(tw + U(0.12), r * 0.42, r * 0.42), cf,
			0x3a3f45, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(wheel, hub)
		if front then
			local pivot = part(model, "SteerPivot" .. name, Vector3.new(U(0.3), U(0.3), U(0.3)), cf,
				0xffffff, Enum.Material.SmoothPlastic, { transparency = 1, collide = false, massless = true })
			joint("Steer" .. name, chassis, pivot, cf)
			joint("Spin" .. name, pivot, wheel, cf)
		else
			joint("Spin" .. name, chassis, wheel, cf)
		end
	end
	addWheel("FL", -W / 2 - U(0.05), axleF, true)
	addWheel("FR", W / 2 + U(0.05), axleF, true)
	addWheel("RL", -W / 2 - U(0.05), axleR, false)
	addWheel("RR", W / 2 + U(0.05), axleR, false)
	if spec.cls == "truck" then
		addWheel("R2L", -W / 2 - U(0.05), axleR + U(1.7), false)
		addWheel("R2R", W / 2 + U(0.05), axleR + U(1.7), false)
	end

	-- кузов и кабина по классам (перед — минус Z)
	local bodyY = U(rU + 0.32)
	local lowBody = box(model, "BodyLow", W, U(0.55), L, 0, bodyY + U(0.28), 0, paint, Enum.Material.SmoothPlastic)
	weld(chassis, lowBody)
	local function panel(name, sx, sy, sz, x, y, z, hex, mat, o)
		o = o or {}
		local p = part(model, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, mat or Enum.Material.SmoothPlastic, o)
		weld(chassis, p)
		return p
	end
	-- бамперы, фары, номер
	panel("BumperF", W * 0.96, U(0.42), U(0.22), 0, U(rU + 0.35), -L / 2 - U(0.02), 0x1d1f22, Enum.Material.Metal)
	panel("BumperR", W * 0.96, U(0.35), U(0.2), 0, U(rU + 0.32), L / 2 + U(0.02), 0x1d1f22, Enum.Material.Metal)
	panel("LightFL", U(0.5), U(0.22), U(0.1), -W * 0.32, U(rU + 0.62), -L / 2 - U(0.06), 0xfff6cf, Enum.Material.Neon, { collide = false })
	panel("LightFR", U(0.5), U(0.22), U(0.1), W * 0.32, U(rU + 0.62), -L / 2 - U(0.06), 0xfff6cf, Enum.Material.Neon, { collide = false })
	panel("LightRL", U(0.45), U(0.2), U(0.08), -W * 0.35, U(rU + 0.58), L / 2 + U(0.06), 0xd81414, Enum.Material.Neon, { collide = false })
	panel("LightRR", U(0.45), U(0.2), U(0.08), W * 0.35, U(rU + 0.58), L / 2 + U(0.06), 0xd81414, Enum.Material.Neon, { collide = false })
	panel("Plate", U(1.1), U(0.3), U(0.06), 0, U(rU + 0.45), L / 2 + U(0.14), 0xf2f3f4, Enum.Material.SmoothPlastic, { collide = false })

	local bedLocal
	local seatPos
	if spec.cls == "car" then
		panel("BodyUp", W * 0.92, U(0.5), L * 0.42, 0, U(rU + 0.85), L * 0.04, paint)
		panel("CabinGlass", W * 0.86, U(0.42), L * 0.36, 0, U(rU + 1.28), L * 0.05, 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("Roof", W * 0.88, U(0.09), L * 0.34, 0, U(rU + 1.53), L * 0.05, paint)
		panel("Grille", W * 0.8, U(0.16), U(0.5), 0, U(rU + 0.72), -L / 2 + U(0.3), 0xd8dde2, Enum.Material.Metal)
		bedLocal = Vector3.new(0, U(rU + 0.6), 0)
		seatPos = Vector3.new(-W * 0.22, U(rU + 0.95), L * 0.08)
	elseif spec.cls == "pickup" then
		panel("Cab", W * 0.94, U(0.95), L * 0.44, 0, U(rU + 1.0), -L * 0.24, paint)
		panel("CabGlass", W * 0.88, U(0.5), L * 0.34, 0, U(rU + 1.45), -L * 0.26, 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("CabRoof", W * 0.9, U(0.09), L * 0.32, 0, U(rU + 1.74), -L * 0.26, paint)
		panel("Grille", W * 0.8, U(0.18), U(0.5), 0, U(rU + 0.75), -L / 2 + U(0.28), 0xd8dde2, Enum.Material.Metal)
		panel("BedFloor", W * 0.92, U(0.14), L * 0.42, 0, U(rU + 0.62), L * 0.26, 0x1d1f22)
		panel("BedWallL", U(0.12), U(0.55), L * 0.42, -W * 0.46, U(rU + 0.9), L * 0.26, paint)
		panel("BedWallR", U(0.12), U(0.55), L * 0.42, W * 0.46, U(rU + 0.9), L * 0.26, paint)
		panel("Tailgate", W * 0.92, U(0.55), U(0.12), 0, U(rU + 0.9), L * 0.47, paint)
		bedLocal = Vector3.new(0, U(rU + 0.7), L * 0.26)
		seatPos = Vector3.new(-W * 0.22, U(rU + 1.05), -L * 0.22)
	elseif spec.cls == "gazelle" then
		panel("Cab", W * 0.94, U(1.0), L * 0.3, 0, U(rU + 1.05), -L * 0.33, paint)
		panel("CabGlass", W * 0.88, U(0.55), L * 0.2, 0, U(rU + 1.62), -L * 0.37, 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("CabRoof", W * 0.92, U(0.1), L * 0.26, 0, U(rU + 1.92), -L * 0.33, paint)
		local idx = tonumber(spec.id:match("_(%d+)$")) or 1
		if idx % 2 == 1 then
			panel("VanBox", W * 0.98, U(spec.hgt - 0.4), L * 0.6, 0, U(rU + 0.6) + U(spec.hgt - 0.4) / 2, L * 0.16, paint)
			panel("VanStripe", W, U(0.3), L * 0.6, 0, U(rU + 0.85), L * 0.16, 0xf2f3f4)
		else
			panel("Deck", W * 0.94, U(0.16), L * 0.56, 0, U(rU + 0.66), L * 0.18, 0x2b2f34, Enum.Material.Metal)
			for _, s in ipairs({ -1, 1 }) do
				for i = 0, 2 do
					panel("BoardSide", U(0.1), U(0.22), L * 0.54, s * W * 0.47, U(rU + 0.95) + i * U(0.3), L * 0.18, paint)
				end
			end
		end
		bedLocal = Vector3.new(0, U(rU + 0.78), L * 0.16)
		seatPos = Vector3.new(-W * 0.22, U(rU + 1.1), -L * 0.3)
	else -- truck
		local cabZ = -(L / 2 - U(1.35))
		panel("Cab", W * 0.96, U(1.65), U(2.1), 0, U(rU + 1.25), cabZ, paint)
		panel("CabGlass", W * 0.9, U(0.62), U(0.9), 0, U(rU + 1.72), cabZ - U(0.75), 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		panel("Grille", W * 0.9, U(0.55), U(1.0), 0, U(rU + 0.72), cabZ - U(1.06), 0xd8dde2, Enum.Material.Metal)
		panel("CabRoof", W * 0.92, U(0.12), U(1.7), 0, U(rU + 2.12), cabZ, paint)
		panel("Deflector", W * 0.9, U(1.5), U(0.12), 0, U(rU + 2.5), cabZ + U(1.05), paint, Enum.Material.SmoothPlastic, { rot = CFrame.Angles(0.35, 0, 0) })
		panel("MirrorL", U(0.08), U(0.5), U(0.3), -W / 2 - U(0.28), U(rU + 1.8), cabZ - U(0.9), 0x1d1f22, Enum.Material.Metal, { collide = false })
		panel("MirrorR", U(0.08), U(0.5), U(0.3), W / 2 + U(0.28), U(rU + 1.8), cabZ - U(0.9), 0x1d1f22, Enum.Material.Metal, { collide = false })
		local tank = part(model, "FuelTank", Vector3.new(U(1.8), U(0.84), U(0.84)),
			CFrame.new(-W / 2 + U(0.35), U(rU + 0.45), cabZ + U(1.6)) * CFrame.Angles(0, math.rad(90), 0),
			0xd8dde2, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(chassis, tank)
		local stack = part(model, "Exhaust", Vector3.new(U(2.6), U(0.22), U(0.22)),
			CFrame.new(W / 2 - U(0.2), U(rU + 1.9), cabZ + U(1.15)) * CFrame.Angles(0, 0, math.rad(90)),
			0xd8dde2, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(chassis, stack)
		local idx = tonumber(spec.id:match("_(%d+)$")) or 1
		local deckZ, deckLen = L * 0.2, L * 0.52
		if idx % 3 == 0 then
			panel("Deck", W * 0.96, U(0.18), deckLen, 0, U(rU + 0.85), deckZ, 0x2b2f34, Enum.Material.Metal)
			for _, s in ipairs({ -1, 1 }) do
				for i = 0, 2 do
					panel("DeckBoard", U(0.1), U(0.22), deckLen, s * W * 0.48, U(rU + 1.2) + i * U(0.32), deckZ, paint)
				end
			end
			panel("DeckBack", W * 0.96, U(0.9), U(0.12), 0, U(rU + 1.3), deckZ + deckLen / 2, paint)
		elseif idx % 3 == 1 then
			panel("Box", W * 0.98, U(2.1), deckLen, 0, U(rU + 1.95), deckZ, paint)
			panel("BoxStripe", W, U(0.35), deckLen, 0, U(rU + 1.15), deckZ, 0xf2f3f4)
		else
			panel("Tipper", W * 0.94, U(1.15), deckLen, 0, U(rU + 1.5), deckZ, 0xe07b39, Enum.Material.Metal)
		end
		bedLocal = Vector3.new(0, U(rU + 0.98), deckZ)
		seatPos = Vector3.new(-W * 0.22, U(rU + 1.35), cabZ + U(0.3))
	end

	-- аксессуары (визуал)
	if acc.ac_bullbar or acc.ac_lights then
		panel("BullbarTop", W * 0.7, U(0.14), U(0.14), 0, U(rU + 0.95), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("BullbarBot", W * 0.7, U(0.14), U(0.14), 0, U(rU + 0.45), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("BullbarL", U(0.14), U(0.8), U(0.14), -W * 0.34, U(rU + 0.7), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("BullbarR", U(0.14), U(0.8), U(0.14), W * 0.34, U(rU + 0.7), -L / 2 - U(0.42), 0xd8dde2, Enum.Material.Metal, { collide = false })
	end
	if acc.ac_lights then
		panel("AuxLightL", U(0.34), U(0.34), U(0.22), -W * 0.22, U(rU + 1.35), -L / 2 - U(0.3), 0xfff6cf, Enum.Material.Neon, { collide = false })
		panel("AuxLightR", U(0.34), U(0.34), U(0.22), W * 0.22, U(rU + 1.35), -L / 2 - U(0.3), 0xfff6cf, Enum.Material.Neon, { collide = false })
	end
	if acc.ac_winch then panel("Winch", U(0.9), U(0.4), U(0.4), 0, U(rU + 0.5), -L / 2 - U(0.3), 0x22252a, Enum.Material.Metal) end
	if acc.ac_hitch then panel("Hitch", U(0.5), U(0.3), U(0.6), 0, U(rU + 0.4), L / 2 + U(0.3), 0x22252a, Enum.Material.Metal) end
	if acc.ac_roofbox then panel("RoofBox", W * 0.6, U(0.42), L * 0.3, 0, U(spec.hgt) + U(0.3), spec.cls == "car" and 0 or -L * 0.2, 0x1d1f22) end
	if acc.ac_beacon then panel("Beacon", U(0.32), U(0.3), U(0.32), 0, U(spec.hgt) + U(0.3), spec.cls == "truck" and -(L / 2 - U(1.35)) or -L * 0.2, 0xff9a1c, Enum.Material.Neon, { collide = false }) end
	if acc.ac_snorkel and spec.cls ~= "gazelle" then panel("Snorkel", U(0.18), U(1.3), U(0.18), W / 2 + U(0.08), U(rU + 1.7), spec.cls == "truck" and -(L / 2 - U(0.6)) or -L * 0.42, 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false }) end
	if acc.ac_spoiler and (spec.cls == "car" or spec.cls == "pickup") then
		panel("Spoiler", W * 0.8, U(0.1), U(0.5), 0, U(rU + 1.45), L / 2 - U(0.35), 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false })
	end
	if acc.ac_mudflaps then
		panel("MudL", W * 0.24, U(0.5), U(0.08), -W * 0.4, U(rU * 0.7), axleR + r + U(0.2), 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false })
		panel("MudR", W * 0.24, U(0.5), U(0.08), W * 0.4, U(rU * 0.7), axleR + r + U(0.2), 0x1d1f22, Enum.Material.SmoothPlastic, { collide = false })
	end
	if acc.ac_tank then
		local at = part(model, "ExtraTank", Vector3.new(U(1.4), U(0.72), U(0.72)),
			CFrame.new(W / 2 - U(0.1), U(rU + 0.3), 0) * CFrame.Angles(0, math.rad(90), 0),
			0xd8dde2, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(chassis, at)
	end
	if acc.ac_decals then
		panel("DecalL", U(0.06), U(0.3), L * 0.7, -W / 2 - U(0.03), U(rU + 0.95), -L * 0.08, 0xf2b544, Enum.Material.SmoothPlastic, { collide = false })
		panel("DecalR", U(0.06), U(0.3), L * 0.7, W / 2 + U(0.03), U(rU + 0.95), -L * 0.08, 0xf2b544, Enum.Material.SmoothPlastic, { collide = false })
	end
	if acc.ac_rack and spec.cls == "pickup" then
		panel("Rack1", W * 0.9, U(0.1), U(0.18), 0, U(rU + 1.55), L * 0.12, 0xd8dde2, Enum.Material.Metal, { collide = false })
		panel("Rack2", W * 0.9, U(0.1), U(0.18), 0, U(rU + 1.55), L * 0.42, 0xd8dde2, Enum.Material.Metal, { collide = false })
	end

	-- водительское сиденье
	local seatPart = Instance.new("VehicleSeat")
	seatPart.Name = "DriveSeat"
	seatPart.Size = Vector3.new(U(1.1), U(0.5), U(1.1))
	seatPart.CFrame = CFrame.new(seatPos)
	seatPart.Color = colr(0x3a3f45)
	seatPart.Material = Enum.Material.SmoothPlastic
	seatPart.CanCollide = false
	seatPart.MaxSpeed = 0 -- движение ведёт VehicleDrive, не штатный мотор сиденья
	seatPart.Torque = 0
	seatPart.Parent = model
	weld(chassis, seatPart)

	-- атрибуты для VehicleDrive и GameServer
	chassis:SetAttribute("TT_SpecId", spec.id)
	chassis:SetAttribute("TT_TopSpeed", spec.top * S / 3.6)
	chassis:SetAttribute("TT_Accel", spec.accel * 15)
	chassis:SetAttribute("TT_Cons", spec.cons)
	chassis:SetAttribute("TT_Tank", spec.tank)
	chassis:SetAttribute("TT_Fuel", opts.fuel or spec.tank * 0.6)
	chassis:SetAttribute("TT_Damage", opts.damage or 0)
	chassis:SetAttribute("TT_WheelR", r)
	chassis:SetAttribute("TT_BedLocal", bedLocal)
	chassis:SetAttribute("TT_HitchLocal", Vector3.new(0, U(rU + 0.35), L / 2 + U(0.9)))
	chassis:SetAttribute("TT_Driving", driveable)
	model:SetAttribute("TT_SpecId", spec.id)
	model:SetAttribute("TT_Paint", paint)

	model.PrimaryPart = chassis
	if driveable then
		cloneTemplate("VehicleDrive", model)
	else
		-- выставочная машина: всё anchored, скрипт езды не нужен
		seatPart.MaxSpeed = 0
		anchorAll(model)
	end
	return model
end

-- ============================================================
-- ПРИЦЕП (перед (дышло) — минус Z, как у тягача)
-- ============================================================
function Builder.BuildTrailer(tr, opts)
	opts = opts or {}
	local model = Instance.new("Model")
	model.Name = tr.id
	local L, W = U(tr.len), U(2.5)
	local r = U(0.48)
	local root = part(model, "TrailerRoot", Vector3.new(W, U(0.35), L), CFrame.new(0, U(0.65), 0), 0x2b2f34, Enum.Material.Metal)
	local function wheelAt(x, z, name)
		local cf = CFrame.new(x, r, z)
		local w = part(model, "Wheel" .. name, Vector3.new(U(0.4), r * 2, r * 2), cf, 0x17181a, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder })
		local rim = part(model, "Rim" .. name, Vector3.new(U(0.47), r * 1.1, r * 1.1), cf, 0x9aa0a8, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(w, rim)
		joint("Spin" .. name, root, w, cf)
	end
	wheelAt(-W / 2 - U(0.1), L * 0.22, "L1"); wheelAt(W / 2 + U(0.1), L * 0.22, "R1")
	wheelAt(-W / 2 - U(0.1), L * 0.38, "L2"); wheelAt(W / 2 + U(0.1), L * 0.38, "R2")
	local function panel(name, sx, sy, sz, x, y, z, hex, mat, o)
		local p = part(model, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, mat or Enum.Material.SmoothPlastic, o)
		weld(root, p); return p
	end
	panel("Drawbar", U(0.4), U(0.25), U(2.4), 0, U(0.75), -L / 2 - U(1.0), 0x2b2f34, Enum.Material.Metal)
	panel("HitchCup", U(0.5), U(0.4), U(0.5), 0, U(0.85), -L / 2 - U(2.0), 0xd8dde2, Enum.Material.Metal)
	panel("LightL", U(0.5), U(0.2), U(0.1), -W * 0.4, U(0.95), L / 2 + U(0.05), 0xd81414, Enum.Material.Neon, { collide = false })
	panel("LightR", U(0.5), U(0.2), U(0.1), W * 0.4, U(0.95), L / 2 + U(0.05), 0xd81414, Enum.Material.Neon, { collide = false })
	local bedY = U(0.85)
	if tr.id == "tr_tent" then
		panel("Tent", W, U(2.3), L * 0.82, 0, U(2.0), L * 0.05, tr.color, Enum.Material.Fabric)
		local top = part(model, "TentTop", Vector3.new(L * 0.82, U(2.5), U(2.5)),
			CFrame.new(0, U(3.0), L * 0.05) * CFrame.Angles(0, math.rad(90), 0), tr.color, Enum.Material.Fabric, { shape = Enum.PartType.Cylinder })
		weld(root, top)
	elseif tr.id == "tr_fridge" then
		panel("Fridge", W, U(2.5), L * 0.84, 0, U(2.05), L * 0.05, 0xf2f3f4)
		panel("FridgeUnit", U(1.6), U(1.2), U(0.5), 0, U(2.1), -L * 0.42, 0x9fd8e8, Enum.Material.Metal)
	elseif tr.id == "tr_tank" then
		local t = part(model, "Tank", Vector3.new(L * 0.8, U(2.5), U(2.5)),
			CFrame.new(0, U(2.0), L * 0.05) * CFrame.Angles(0, math.rad(90), 0), tr.color, Enum.Material.Metal, { shape = Enum.PartType.Cylinder })
		weld(root, t)
		panel("TankCap", U(1.0), U(0.5), U(1.0), 0, U(3.3), L * 0.05, 0xd8dde2, Enum.Material.Metal)
	elseif tr.id == "tr_cont" then
		panel("Container", U(2.45), U(2.5), L * 0.9, 0, U(2.05), L * 0.05, 0xc7512c, Enum.Material.Metal)
	elseif tr.id == "tr_logs" then
		panel("StakeL", U(0.18), U(1.6), L * 0.85, -W / 2 + U(0.15), U(1.6), L * 0.05, 0x2b2f34, Enum.Material.Metal)
		panel("StakeR", U(0.18), U(1.6), L * 0.85, W / 2 - U(0.15), U(1.6), L * 0.05, 0x2b2f34, Enum.Material.Metal)
	elseif tr.id == "tr_car" then
		panel("DeckLow", W, U(0.25), L * 0.9, 0, U(1.1), L * 0.05, tr.color, Enum.Material.Metal)
		panel("DeckUp", W, U(0.25), L * 0.9, 0, U(2.3), L * 0.05, tr.color, Enum.Material.Metal)
		for _, sx in ipairs({ -1, 1 }) do
			panel("PostF", U(0.18), U(1.3), U(0.18), sx * (W / 2 - U(0.2)), U(1.7), -L * 0.3, 0x2b2f34, Enum.Material.Metal)
			panel("PostR", U(0.18), U(1.3), U(0.18), sx * (W / 2 - U(0.2)), U(1.7), L * 0.35, 0x2b2f34, Enum.Material.Metal)
		end
		bedY = U(2.45)
	elseif tr.id == "tr_lowbed" then
		panel("LowDeck", W, U(0.3), L * 0.92, 0, U(0.55), L * 0.05, 0x22252a, Enum.Material.Metal)
		bedY = U(0.75)
	elseif tr.id == "tr_dump" then
		panel("DumpBox", W, U(1.5), L * 0.84, 0, U(1.6), L * 0.05, tr.color, Enum.Material.Metal)
	elseif tr.id == "tr_grain" then
		panel("GrainBox", W, U(1.7), L * 0.84, 0, U(1.7), L * 0.05, tr.color, Enum.Material.Metal)
		panel("GrainTop", W * 0.8, U(0.2), L * 0.7, 0, U(2.6), L * 0.05, 0x1d1f22)
	elseif tr.id == "tr_panel" then
		panel("FrameL", U(0.2), U(2.4), L * 0.8, -U(0.7), U(1.9), L * 0.05, 0x2b2f34, Enum.Material.Metal, { rot = CFrame.Angles(0, 0, 0.5) })
		panel("FrameR", U(0.2), U(2.4), L * 0.8, U(0.7), U(1.9), L * 0.05, 0x2b2f34, Enum.Material.Metal, { rot = CFrame.Angles(0, 0, -0.5) })
	elseif tr.id == "tr_pipes" then
		panel("CradleL", U(0.18), U(1.1), L * 0.85, -W / 2 + U(0.15), U(1.4), L * 0.05, 0x2b2f34, Enum.Material.Metal)
		panel("CradleR", U(0.18), U(1.1), L * 0.85, W / 2 - U(0.15), U(1.4), L * 0.05, 0x2b2f34, Enum.Material.Metal)
	else
		panel("FlatBox", W, U(1.1), L * 0.84, 0, U(1.4), L * 0.05, tr.color, Enum.Material.Metal)
	end
	root:SetAttribute("TT_HalfLen", L / 2)
	root:SetAttribute("TT_BedLocal", Vector3.new(0, bedY, L * 0.05))
	model.PrimaryPart = root
	model:SetAttribute("TT_TrailerId", tr.id)
	cloneTemplate("TrailerTow", model)
	if opts.display then anchorAll(model) end
	return model
end

-- ============================================================
-- ГРУЗ (корень — палета CargoRoot, низ модели на y=0)
-- ============================================================
function Builder.BuildCargo(cargo)
	local model = Instance.new("Model")
	model.Name = "Cargo_" .. cargo.id
	local r = part(model, "CargoRoot", Vector3.new(U(2.3), U(0.3), U(3.6)), CFrame.new(0, U(0.15), 0), 0x8a6b45, Enum.Material.Wood)
	local function panel(name, sx, sy, sz, x, y, z, hex, mat, o)
		local p = part(model, name, Vector3.new(sx, sy, sz), CFrame.new(x, y, z), hex, mat or Enum.Material.SmoothPlastic, o)
		weld(r, p); return p
	end
	local function cyl(name, d, len, x, y, z, hex, mat, rotY, rotZ)
		local p = part(model, name, Vector3.new(len, d, d), CFrame.new(x, y, z) * CFrame.Angles(rotY or 0, 0, rotZ or 0),
			hex, mat or Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder })
		weld(r, p); return p
	end
	local kind = cargo.kind
	if kind == "container" then
		panel("Cont", U(2.3), U(2.3), U(4.6), 0, U(1.45), 0, cargo.color, Enum.Material.Metal)
		for i = -1, 1 do panel("ContDoor", U(2.0), U(2.0), U(0.15), 0, U(1.45), i * U(1.6), 0x22252a, Enum.Material.Metal, { collide = false }) end
	elseif kind == "crates" or kind == "furniture" or kind == "food" or kind == "electronics" then
		local base = kind == "electronics" and 0x2e3a46 or (kind == "food" and 0xeef2ee or 0xc8a165)
		for i = 0, 5 do
			panel("Crate", U(0.95), U(0.8), U(0.95), U(-0.55 + (i % 2) * 1.1), U(0.7 + math.floor(i / 2) * 0.82), U(-0.9 + (i % 3) * 0.9), i % 2 == 0 and base or cargo.color, Enum.Material.Wood)
		end
		if kind == "food" then panel("FoodStripe", U(2.3), U(0.3), U(2.6), 0, U(1.3), 0, 0x57d977, Enum.Material.SmoothPlastic, { collide = false }) end
		if kind == "electronics" then panel("ServerStripe", U(2.3), U(0.25), U(2.6), 0, U(1.2), 0, 0x7cc7ff, Enum.Material.Neon, { collide = false }) end
	elseif kind == "barrels" then
		for i = 0, 5 do cyl("Barrel", U(0.84), U(1.15), U(-0.7 + (i % 3) * 0.7), U(0.88), U(-0.9 + math.floor(i / 3) * 1.5), i % 2 == 0 and cargo.color or 0x2b5fb3, Enum.Material.Metal, 0, math.rad(90)) end
	elseif kind == "pipes" then
		for i = 0, 4 do cyl("Pipe", U(0.6), U(4.4), U(-0.7 + (i % 3) * 0.7), U(0.6 + math.floor(i / 3) * 0.55), 0, 0xd8dde2, Enum.Material.Metal, math.rad(90), 0) end
	elseif kind == "logs" then
		for i = 0, 4 do cyl("Log", U(0.68), U(4.6), U(-0.75 + (i % 3) * 0.75), U(0.64 + math.floor(i / 3) * 0.6), 0, 0x8a6b45, Enum.Material.Wood, math.rad(90), 0) end
	elseif kind == "blocks" or kind == "concrete" then
		for i = 0, 7 do panel("Block", U(1.0), U(0.5), U(1.6), U(-0.55 + (i % 2) * 1.1), U(0.55 + math.floor(i / 2) * 0.52), U(-0.9 + (i % 4) * 0.55), 0xb8bcc0, Enum.Material.Concrete) end
		if kind == "concrete" then panel("Slab", U(2.2), U(0.25), U(3.4), 0, U(2.4), 0, 0xc4c8cc, Enum.Material.Concrete) end
	elseif kind == "boards" then
		for i = 0, 5 do panel("Board", U(2.2), U(0.22), U(3.8), 0, U(0.42 + i * 0.24), 0, i % 2 == 0 and 0xd8b078 or 0xc8a165, Enum.Material.Wood) end
	elseif kind == "tanks" or kind == "fuel" then
		cyl("Tank", U(1.9), U(3.8), 0, U(1.4), 0, kind == "fuel" and 0xd8432b or 0xf2f3f4, Enum.Material.Metal, math.rad(90), 0)
		panel("TankBase", U(2.0), U(0.5), U(3.4), 0, U(0.55), 0, 0x2b2f34, Enum.Material.Metal)
		cyl("TankCap", U(0.7), U(0.4), 0, U(2.5), U(-0.8), 0xd8dde2, Enum.Material.Metal, 0, math.rad(90))
	elseif kind == "car" then
		panel("MiniBody", U(1.9), U(0.62), U(4.4), 0, U(0.85), 0, cargo.color)
		panel("MiniCabin", U(1.7), U(0.5), U(2.0), 0, U(1.4), U(0.2), 0x22303e, Enum.Material.Glass, { transparency = 0.25 })
		for _, px in ipairs({ -1, 1 }) do for _, pz in ipairs({ -1, 1 }) do
			cyl("MiniWheel", U(0.66), U(0.28), px * U(0.95), U(0.33), pz * U(1.45), 0x17181a, Enum.Material.SmoothPlastic, 0, 0)
		end end
	elseif kind == "grain" then
		panel("Bunker", U(2.3), U(0.9), U(4.2), 0, U(0.75), 0, cargo.color, Enum.Material.Metal)
		local mound = part(model, "Mound", Vector3.new(U(2.2), U(1.0), U(3.6)), CFrame.new(0, U(1.5), 0), 0xe3c878, Enum.Material.Sand, { shape = Enum.PartType.Ball })
		weld(r, mound)
	elseif kind == "metal" then
		panel("MetalBase", U(2.2), U(0.4), U(3.6), 0, U(0.5), 0, 0x2b2f34, Enum.Material.Metal)
		cyl("Roll1", U(1.7), U(1.8), U(-0.4), U(1.35), U(-0.8), 0xd8dde2, Enum.Material.Metal, 0, 0)
		cyl("Roll2", U(1.7), U(1.8), U(-0.4), U(1.35), U(1.1), 0xd8dde2, Enum.Material.Metal, 0, 0)
	elseif kind == "tires" then
		for i = 0, 4 do
			local x = U(-0.55 + (i % 2) * 1.1)
			cyl("Tire", U(1.1), U(0.5), x, U(0.55 + math.floor(i / 2) * 0.55), 0, 0x17181a, Enum.Material.SmoothPlastic, 0, 0)
			cyl("TireHole", U(0.55), U(0.54), x, U(0.55 + math.floor(i / 2) * 0.55), 0, 0x2b2f34, Enum.Material.SmoothPlastic, 0, 0)
		end
	elseif kind == "glass" then
		panel("GlassPane", U(2.2), U(2.0), U(0.18), 0, U(1.3), 0, 0xa8d8e8, Enum.Material.Glass, { transparency = 0.45 })
		panel("GlassFrameB", U(2.4), U(0.25), U(0.5), 0, U(0.42), 0, 0x6b4a2f, Enum.Material.Wood)
		panel("GlassFrameT", U(2.4), U(0.25), U(0.5), 0, U(2.25), 0, 0x6b4a2f, Enum.Material.Wood)
	elseif kind == "machinery" then
		panel("Machine", U(2.1), U(1.7), U(3.2), 0, U(1.15), 0, cargo.color, Enum.Material.Metal)
		cyl("MachineTop", U(0.8), U(2.4), 0, U(2.3), 0, 0xd8dde2, Enum.Material.Metal, math.rad(90), 0)
		panel("MachineBox", U(1.2), U(0.7), U(1.2), 0, U(2.3), U(0.8), 0x2b2f34, Enum.Material.Metal)
	else -- small
		panel("Small1", U(1.5), U(0.9), U(2.2), 0, U(0.75), 0, cargo.color)
		panel("Small2", U(1.1), U(0.7), U(1.4), U(0.15), U(1.55), U(-0.2), 0xd8d3c5)
	end
	model.PrimaryPart = r
	model:SetAttribute("TT_CargoId", cargo.id)
	model:SetAttribute("TT_CargoKind", kind)
	return model
end

-- ============================================================
-- ГРАЖДАНИН R15 (честные Motor6D-имена и точки вращения)
-- ============================================================
function Builder.BuildCitizen(spec, opts)
	opts = opts or {}
	local hs = spec.height or 1
	local model = Instance.new("Model")
	model.Name = spec.id
	local function P(name, sx, sy, sz, x, y, z, hex, mat, o)
		o = o or {}
		local p = part(model, name, Vector3.new(sx * hs, sy * hs, sz * hs), CFrame.new(x * hs, y * hs, z * hs), hex, mat or Enum.Material.SmoothPlastic, o)
		return p
	end
	local function J(name, p0, p1, jx, jy, jz)
		joint(name, p0, p1, CFrame.new(jx * hs, jy * hs, jz * hs))
	end
	-- ноги (перед — минус Z, стопа вперёд)
	local parts = {}
	for _, side in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
		local sName, sgn = side[1], side[2]
		local x = sgn * 0.5
		parts[sName .. "Foot"] = P(sName .. "Foot", 1, 0.6, 1.4, x, 0.3, -0.15, spec.shoes)
		parts[sName .. "LowerLeg"] = P(sName .. "LowerLeg", 1, 1, 1, x, 1.1, 0, spec.pants)
		parts[sName .. "UpperLeg"] = P(sName .. "UpperLeg", 1, 1, 1, x, 2.1, 0, spec.pants)
	end
	parts.LowerTorso = P("LowerTorso", 2, 1, 1, 0, 3.1, 0, spec.pants)
	parts.UpperTorso = P("UpperTorso", 2, 1, 1, 0, 4.1, 0, spec.shirt)
	for _, side in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
		local sName, sgn = side[1], side[2]
		local x = sgn * 1.5
		parts[sName .. "UpperArm"] = P(sName .. "UpperArm", 1, 1, 1, x, 4.1, 0, spec.shirt)
		parts[sName .. "LowerArm"] = P(sName .. "LowerArm", 1, 1, 1, x, 3.1, 0, spec.skin)
		parts[sName .. "Hand"] = P(sName .. "Hand", 1, 1, 1, x, 2.1, 0, spec.skin)
	end
	parts.Head = P("Head", 1.2, 1.2, 1.2, 0, 5.3, 0, spec.skin)
	local hrp = P("HumanoidRootPart", 2, 2, 1, 0, 3.1, 0, 0xffffff, Enum.Material.SmoothPlastic, { transparency = 1, collide = false })
	-- лицо: глаза и рот на передней грани (-Z)
	for _, sx in ipairs({ -0.28, 0.28 }) do
		local eye = P("Eye", 0.14, 0.18, 0.05, sx, 5.42, -0.61, 0x17181a, Enum.Material.SmoothPlastic, { collide = false, massless = true })
		weld(parts.Head, eye)
	end
	local mouth = P("Mouth", 0.4, 0.08, 0.05, 0, 5.05, -0.61, 0x17181a, Enum.Material.SmoothPlastic, { collide = false, massless = true })
	weld(parts.Head, mouth)
	-- волосы / головные уборы
	if spec.hairStyle == "hair" or spec.hairStyle == "bun" then
		local hair = P("Hair", 1.3, 0.4, 1.3, 0, 5.95, 0.05, spec.hairColor, Enum.Material.SmoothPlastic, { collide = false, massless = true })
		weld(parts.Head, hair)
		local back = P("HairBack", 1.3, 0.8, 0.25, 0, 5.6, 0.55, spec.hairColor, Enum.Material.SmoothPlastic, { collide = false, massless = true })
		weld(parts.Head, back)
		if spec.hairStyle == "bun" then
			local bun = part(model, "Bun", Vector3.new(0.45 * hs, 0.45 * hs, 0.45 * hs), CFrame.new(0, 6.25 * hs, 0.45 * hs), spec.hairColor, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Ball, collide = false, massless = true })
			weld(parts.Head, bun)
		end
	end
	if spec.hat == "cap" then
		local capHex = spec.role == "Полицейский" and 0x27435e or spec.shirt
		local cap = part(model, "Cap", Vector3.new(0.5 * hs, 1.35 * hs, 1.35 * hs), CFrame.new(0, 6.0 * hs, 0) * CFrame.Angles(0, 0, math.rad(90)), capHex, Enum.Material.Fabric, { shape = Enum.PartType.Cylinder, collide = false, massless = true })
		weld(parts.Head, cap)
		local brim = P("CapBrim", 0.9, 0.12, 0.7, 0, 5.88, -0.85, capHex, Enum.Material.Fabric, { collide = false, massless = true })
		weld(parts.Head, brim)
	elseif spec.hat == "hardhat" then
		local dome = part(model, "Hardhat", Vector3.new(1.5 * hs, 0.85 * hs, 1.5 * hs), CFrame.new(0, 5.95 * hs, 0), 0xf2b544, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Ball, collide = false, massless = true })
		weld(parts.Head, dome)
		local brim = part(model, "HardhatBrim", Vector3.new(0.14 * hs, 1.7 * hs, 1.7 * hs), CFrame.new(0, 5.82 * hs, 0) * CFrame.Angles(0, 0, math.rad(90)), 0xf2b544, Enum.Material.SmoothPlastic, { shape = Enum.PartType.Cylinder, collide = false, massless = true })
		weld(parts.Head, brim)
	end
	if spec.role == "Грузчик" or spec.role == "Строитель" or spec.role == "Портовый рабочий" then
		local vest = P("Vest", 2.04, 0.45, 1.04, 0, 4.25, 0, 0xd8e8f0, Enum.Material.Neon, { collide = false, massless = true, transparency = 0.25 })
		weld(parts.UpperTorso, vest)
	end
	-- суставы R15
	J("Root", hrp, parts.LowerTorso, 0, 3.1, 0)
	J("Waist", parts.LowerTorso, parts.UpperTorso, 0, 3.6, 0)
	J("Neck", parts.UpperTorso, parts.Head, 0, 4.6, 0)
	for _, side in ipairs({ { "Left", -1 }, { "Right", 1 } }) do
		local sName, sgn = side[1], side[2]
		local x = sgn * 1.5
		J(sName .. "Shoulder", parts.UpperTorso, parts[sName .. "UpperArm"], x, 4.6, 0)
		J(sName .. "Elbow", parts[sName .. "UpperArm"], parts[sName .. "LowerArm"], x, 3.6, 0)
		J(sName .. "Wrist", parts[sName .. "LowerArm"], parts[sName .. "Hand"], x, 2.6, 0)
		local lx = sgn * 0.5
		J(sName .. "Hip", parts.LowerTorso, parts[sName .. "UpperLeg"], lx, 2.6, 0)
		J(sName .. "Knee", parts[sName .. "UpperLeg"], parts[sName .. "LowerLeg"], lx, 1.6, 0)
		J(sName .. "Ankle", parts[sName .. "LowerLeg"], parts[sName .. "Foot"], lx, 0.6, 0)
	end
	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R15
	hum.DisplayName = spec.name
	hum.NameDisplayDistance = 70
	hum.HipHeight = 2.7 * hs
	hum.WalkSpeed = 8
	hum.Parent = model
	local num = tonumber(spec.id:match("(%d+)$")) or 1
	hrp:SetAttribute("TT_Static", opts.static or false)
	hrp:SetAttribute("TT_WalkSpeed", 6 + (num % 5))
	model:SetAttribute("TT_CitizenId", spec.id)
	model.PrimaryPart = hrp
	cloneTemplate("CitizenAnim", model)
	return model
end

-- ============================================================
-- КАРТА И ВЫСТАВКА
-- ============================================================
local function roadDistStuds(x, z)
	for _, pair in ipairs(Catalog.roads) do
		local A, B = CITIES[pair[1]], CITIES[pair[2]]
		local ax, az, bx, bz = A.x * S, A.z * S, B.x * S, B.z * S
		local dx, dz = bx - ax, bz - az
		local L2 = dx * dx + dz * dz
		local t = math.clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1)
		local d = math.sqrt((x - (ax + dx * t)) ^ 2 + (z - (az + dz * t)) ^ 2)
		if d < 170 then return d end
	end
	return 1e9
end

function Builder.BuildWorld()
	local old = WS:FindFirstChild("TT_Map")
	if old then old:Destroy() end
	local oldD = WS:FindFirstChild("TT_DepotModels")
	if oldD then oldD:Destroy() end
	Builder.CityZones = {}; Builder.GasZones = {}; Builder.RepairZones = {}; Builder.Plots = {}

	local map = Instance.new("Folder"); map.Name = "TT_Map"; map.Parent = WS
	local ground = part(map, "Ground", Vector3.new(12500, 4, 12500), CFrame.new(0, -2, 0), 0x6f9a52, Enum.Material.Grass, { anchored = true })

	-- дороги с разметкой
	for _, pair in ipairs(Catalog.roads) do
		local A, B = CITIES[pair[1]], CITIES[pair[2]]
		local a, b = cityPos(A), cityPos(B)
		local dir = b - a; local len = dir.Magnitude
		local yaw = math.atan2(dir.X, dir.Z)
		local mid = (a + b) / 2
		local road = part(map, "Road_" .. pair[1] .. "_" .. pair[2], Vector3.new(38, 0.9, len),
			CFrame.new(mid.X, -0.2, mid.Z) * CFrame.Angles(0, yaw, 0), 0x3c4046, Enum.Material.Slate, { anchored = true, collide = false })
		road.CanCollide = true
		local step = 140
		for d = 140, len - 140, step do
			local p = a + dir.Unit * d
			local dash = part(map, "Dash", Vector3.new(2.2, 0.16, 16), CFrame.new(p.X, 0.34, p.Z) * CFrame.Angles(0, yaw, 0),
				0xf2f2ea, Enum.Material.SmoothPlastic, { anchored = true, collide = false })
		end
		-- фонари
		for d = 320, len - 200, 560 do
			for _, sgn in ipairs({ -1, 1 }) do
				local p = a + dir.Unit * d + Vector3.new(dir.Unit.Z, 0, -dir.Unit.X) * (26 * sgn)
				local pole = part(map, "LampPole", Vector3.new(22, 0.8, 0.8), CFrame.new(p.X, 11, p.Z) * CFrame.Angles(0, 0, math.rad(90)), 0x2b2f34, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
				local head = part(map, "LampHead", Vector3.new(4, 0.9, 1.6), CFrame.new(p.X, 22.2, p.Z) * CFrame.Angles(0, yaw, 0), 0xfff2cf, Enum.Material.Neon, { anchored = true, collide = false })
			end
		end
	end

	-- города
	local palette = { 0xcfc8ba, 0xb7c2cc, 0xd8c3a5, 0xc4b8a8, 0xd9c9a8, 0xbccbbe }
	for _, city in ipairs(Catalog.cities) do
		local c = cityPos(city)
		local r = Random.new(math.abs(math.floor(city.x * 3 + city.z * 7 + 1000)) % 100000 + 17)
		local plaza = part(map, "Plaza_" .. city.id, Vector3.new(0.7, 720, 720), CFrame.new(c.X, 0.1, c.Z) * CFrame.Angles(0, 0, math.rad(90)),
			0xa9adb2, Enum.Material.Concrete, { anchored = true, shape = Enum.PartType.Cylinder })
		local n = city.home and 26 or 18
		for i = 1, n do
			local ang = (i / n) * math.pi * 2 + r:NextNumber(-0.12, 0.12)
			local dist = r:NextNumber(510, 1120)
			local x, z = c.X + math.cos(ang) * dist, c.Z + math.sin(ang) * dist
			if math.abs(x - (c.X + 323)) < 220 and math.abs(z - (c.Z + 211)) < 220 then continue end
			local w, d = U(r:NextNumber(18, 38)), U(r:NextNumber(18, 38))
			local h = U(r:NextNumber(14, city.home and 58 or 46))
			local bcol = palette[r:NextInteger(1, #palette)]
			part(map, "Building_" .. city.id, Vector3.new(w, h, d),
				CFrame.new(x, h / 2, z) * CFrame.Angles(0, -ang + math.pi / 2, 0), bcol, r:NextNumber() < 0.5 and Enum.Material.Concrete or Enum.Material.SmoothPlastic, { anchored = true })
			part(map, "Roof", Vector3.new(w * 1.04, 3, d * 1.04), CFrame.new(x, h + 1, z) * CFrame.Angles(0, -ang + math.pi / 2, 0), 0x3a3f45, Enum.Material.Slate, { anchored = true })
		end
		-- склад + зона заказа
		local whX, whZ = c.X + 323, c.Z + 211
		local whYaw = math.atan2(c.X - whX, c.Z - whZ)
		local wh = part(map, "Warehouse_" .. city.id, Vector3.new(U(52), U(17), U(32)),
			CFrame.new(whX, U(8.5), whZ) * CFrame.Angles(0, whYaw, 0), 0xb7c2cc, Enum.Material.Concrete, { anchored = true })
		part(map, "WhRoof", Vector3.new(U(56), 2.5, U(36)), CFrame.new(whX, U(17.8), whZ) * CFrame.Angles(0, whYaw, 0), 0xb33a2b, Enum.Material.SmoothPlastic, { anchored = true })
		local doorPos = Vector3.new(whX, U(5.5), whZ) - Vector3.new(math.sin(whYaw), 0, math.cos(whYaw)) * U(16.5)
		part(map, "WhDoor", Vector3.new(U(20), U(11), 1.6), CFrame.new(doorPos.X, U(5.5), doorPos.Z) * CFrame.Angles(0, whYaw, 0), 0x707880, Enum.Material.Metal, { anchored = true })
		billboard(wh, "СКЛАД · " .. city.name:upper(), 26, 5, Color3.fromRGB(1, 0.85, 0.5), U(19))
		local dirToCenter = (c - Vector3.new(whX, 0, whZ)); dirToCenter = Vector3.new(dirToCenter.X, 0, dirToCenter.Z).Unit
		local zonePos = Vector3.new(whX, 0, whZ) + dirToCenter * 118
		local zone = part(map, "DeliveryZone_" .. city.id, Vector3.new(72, 1.2, 72), CFrame.new(zonePos.X, 0.7, zonePos.Z),
			0x57d977, Enum.Material.Neon, { anchored = true, collide = false, transparency = 0.55 })
		zone:SetAttribute("ZoneType", "delivery")
		zone:SetAttribute("CityId", city.id)
		Builder.CityZones[city.id] = zone
		-- АЗС
		local gasX, gasZ = c.X - 333, c.Z - 245
		local canopy = part(map, "GasCanopy_" .. city.id, Vector3.new(U(30), 3, U(18)), CFrame.new(gasX, 24, gasZ), 0xd8432b, Enum.Material.SmoothPlastic, { anchored = true })
		for _, off in ipairs({ { -44, -24 }, { 44, -24 }, { -44, 24 }, { 44, 24 } }) do
			part(map, "GasPillar", Vector3.new(23, 1.6, 1.6), CFrame.new(gasX + off[1], 11.5, gasZ + off[2]) * CFrame.Angles(0, 0, math.rad(90)), 0xf2f3f4, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Cylinder })
		end
		for _, off in ipairs({ { -20, 0 }, { 20, 0 } }) do
			part(map, "Pump", Vector3.new(5, 11, 3), CFrame.new(gasX + off[1], 5.5, gasZ + off[2]), 0xd8432b, Enum.Material.Metal, { anchored = true })
		end
		local gasZone = part(map, "GasZone_" .. city.id, Vector3.new(80, 1.2, 80), CFrame.new(gasX, 0.7, gasZ), 0x3f9ae0, Enum.Material.Neon, { anchored = true, collide = false, transparency = 0.55 })
		gasZone:SetAttribute("ZoneType", "gas")
		table.insert(Builder.GasZones, gasZone)
		billboard(canopy, "АЗС", 12, 3, Color3.fromRGB(0.55, 0.8, 1), 8)
		-- СТО в Заводске и Волжске
		if city.id == "zavodsk" or city.home then
			local stoX, stoZ = c.X - 544, c.Z + 408
			part(map, "STO_" .. city.id, Vector3.new(U(28), U(11), U(18)), CFrame.new(stoX, U(5.5), stoZ), 0xb7c2cc, Enum.Material.Concrete, { anchored = true })
			local rz = part(map, "RepairZone_" .. city.id, Vector3.new(84, 1.2, 84), CFrame.new(stoX, 0.7, stoZ), 0xf2b544, Enum.Material.Neon, { anchored = true, collide = false, transparency = 0.55 })
			rz:SetAttribute("ZoneType", "repair")
			table.insert(Builder.RepairZones, rz)
		end
		-- табличка города
		local signPole = part(map, "CitySignPole", Vector3.new(30, 1.2, 1.2), CFrame.new(c.X, 15, c.Z) * CFrame.Angles(0, 0, math.rad(90)), 0x2b2f34, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
		billboard(signPole, city.name:upper(), 26, 5.5, Color3.new(1, 1, 1), 20)
	end

	-- офис декоративный в домашнем городе
	local home = CITIES.volzhsk
	local hc = cityPos(home)
	local office = part(map, "MainOffice", Vector3.new(U(30), U(26), U(22)), CFrame.new(hc.X - 265, U(13), hc.Z + 293), 0xcfc8ba, Enum.Material.Concrete, { anchored = true })
	billboard(office, "ОФИС КОМПАНИИ", 24, 4.5, Color3.fromRGB(0.55, 1, 0.7), U(21))

	-- река, порт, аэропорт
	part(map, "River", Vector3.new(1150, 1, 12500), CFrame.new(4520, -0.3, 0), 0x2b7fb3, Enum.Material.Glass, { anchored = true, transparency = 0.15, collide = false })
	local port = CITIES.port; local pc = cityPos(port)
	for i = 0, 2 do
		local cx, cz = pc.X + 646 + i * 157, pc.Z + 442
		for _, off in ipairs({ { -24, -24 }, { 24, -24 }, { -24, 24 }, { 24, 24 } }) do
			part(map, "CraneLeg", Vector3.new(6, 143, 6), CFrame.new(cx + off[1], 71, cz + off[2]), 0xe0a41c, Enum.Material.Metal, { anchored = true })
		end
		part(map, "CraneBoom", Vector3.new(10, 10, 218), CFrame.new(cx, 146, cz + 60), 0xe0a41c, Enum.Material.Metal, { anchored = true })
	end
	local rport = Random.new(991)
	for i = 1, 16 do
		part(map, "PortContainer", Vector3.new(U(13), U(5), U(5.4)),
			CFrame.new(pc.X + rport:NextNumber(510, 1090), U(2.6) + (i % 4 == 0 and U(5.2) or 0), pc.Z + rport:NextNumber(204, 680)) * CFrame.Angles(0, rport:NextNumber(-0.2, 0.2), 0),
			palette[rport:NextInteger(1, #palette)], Enum.Material.Metal, { anchored = true })
	end
	local air = CITIES.airport; local ac = cityPos(air)
	part(map, "Runway", Vector3.new(782, 1.4, 88), CFrame.new(ac.X + 782, 0.4, ac.Z - 714) * CFrame.Angles(0, 0.5, 0), 0x3c4046, Enum.Material.Slate, { anchored = true })
	local plane = Instance.new("Model"); plane.Name = "Plane"; plane.Parent = map
	local fus = part(plane, "Fuselage", Vector3.new(U(40), U(6.4), U(6.4)), CFrame.new(ac.X + 850, 31, ac.Z - 629) * CFrame.Angles(0, 0.5 + math.pi, 0), 0xf2f3f4, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Cylinder })
	part(plane, "Wing", Vector3.new(U(42), 3, U(7)), CFrame.new(ac.X + 850, 28, ac.Z - 636) * CFrame.Angles(0, 0.5, 0), 0xb33a2b, Enum.Material.SmoothPlastic, { anchored = true })
	part(plane, "Tail", Vector3.new(3, U(10), U(6)), CFrame.new(ac.X + 850 - math.sin(0.5) * U(19), 45, ac.Z - 629 + math.cos(0.5) * U(19)) * CFrame.Angles(0, 0.5, 0), 0xb33a2b, Enum.Material.SmoothPlastic, { anchored = true })

	-- деревья и горы
	local rt = Random.new(555)
	local placed, tries = 0, 0
	while placed < 160 and tries < 4000 do
		tries = tries + 1
		local x, z = rt:NextNumber(-5600, 5600), rt:NextNumber(-5600, 5600)
		if x > 3900 then continue end
		local nearCity = false
		for _, city in ipairs(Catalog.cities) do local cp = cityPos(city); if (Vector3.new(x, 0, z) - cp).Magnitude < 1250 then nearCity = true break end end
		if nearCity then continue end
		if roadDistStuds(x, z) < 80 then continue end
		local dc = Builder.DEPOT_CENTER
		if math.abs(x - dc.X) < 1500 and math.abs(z - dc.Z) < 950 then continue end
		local s = rt:NextNumber(0.8, 1.6)
		part(map, "Trunk", Vector3.new(7.5 * s, 1.3 * s, 1.3 * s), CFrame.new(x, 3.7 * s, z) * CFrame.Angles(0, 0, math.rad(90)), 0x6b4a2f, Enum.Material.Wood, { anchored = true, shape = Enum.PartType.Cylinder })
		part(map, "Pine", Vector3.new(10 * s, 13 * s, 10 * s), CFrame.new(x, 12 * s, z), rt:NextNumber() < 0.5 and 0x35663a or 0x4a7a3f, Enum.Material.Grass, { anchored = true, shape = Enum.PartType.Ball })
		placed = placed + 1
	end
	for i = 0, 13 do
		local ang = (i / 14) * math.pi * 2
		local d = rt:NextNumber(5600, 6100)
		local x, z = math.cos(ang) * d, math.sin(ang) * d
		local mh = rt:NextNumber(500, 950)
		part(map, "Mountain", Vector3.new(rt:NextNumber(700, 1050), mh, rt:NextNumber(700, 1050)), CFrame.new(x, mh * 0.22, z), 0x8a8f96, Enum.Material.Rock, { anchored = true, shape = Enum.PartType.Ball })
		part(map, "SnowCap", Vector3.new(280, mh * 0.32, 280), CFrame.new(x, mh * 0.62, z), 0xf4f7fa, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Ball })
	end

	-- участки игроков вокруг Волжска
	local plotOffsets = {
		{ 900, 500 }, { 900, -450 }, { -950, 350 }, { -950, -550 },
		{ 300, 1150 }, { -450, 1150 }, { 1350, 50 }, { 300, -1000 },
	}
	for i, off in ipairs(plotOffsets) do
		local px, pz = hc.X + off[1], hc.Z + off[2]
		local plate = part(map, "Plot_" .. i, Vector3.new(680, 1.5, 560), CFrame.new(px, 0.2, pz), 0xa9adb2, Enum.Material.Concrete, { anchored = true })
		local spawn = Instance.new("SpawnLocation")
		spawn.Name = "PlotSpawn_" .. i
		spawn.Size = Vector3.new(24, 1.5, 24)
		spawn.CFrame = CFrame.new(px - 260, 1.6, pz - 200)
		spawn.Anchored = true
		spawn.Neutral = true
		spawn.AllowTeamChangeOnTouch = false
		spawn.Transparency = 0.4
		spawn.Color = Color3.fromRGB(0.96, 0.71, 0.27)
		spawn.Parent = map
		billboard(plate, "УЧАСТОК " .. i, 16, 3.2, Color3.fromRGB(1, 0.85, 0.5), 26)
		local slots = {}
		for sIdx = 1, 4 do
			local sx, sz = px - 120 + (sIdx - 1) * 85, pz + 120
			part(map, "GarageSlot_" .. i .. "_" .. sIdx, Vector3.new(52, 0.5, 86), CFrame.new(sx, 1.1, sz), 0x3c4046, Enum.Material.Slate, { anchored = true, collide = false })
			table.insert(slots, Vector3.new(sx, 3, sz))
		end
		table.insert(Builder.Plots, { pos = Vector3.new(px, 0, pz), spawn = spawn.CFrame * CFrame.new(0, 4, 0), slots = slots })
	end

	-- Выставку (BuildDepot) GameServer строит отложенно через task.defer:
	-- карта и зоны готовы сразу, детальные модели выставки догружаются в фоне.
	print("[TT] Карта построена: города, дороги, участки.")
end

-- Выставка ВСЕХ моделей — отдельно от карты (юго-запад), как в ТЗ
function Builder.BuildDepot()
	local old = WS:FindFirstChild("TT_DepotModels")
	if old then old:Destroy() end
	local folder = Instance.new("Folder"); folder.Name = "TT_DepotModels"; folder.Parent = WS
	local C = Builder.DEPOT_CENTER
	local pad = part(folder, "DepotPad", Vector3.new(U(760), 2, U(460)), CFrame.new(C.X, 0.4, C.Z), 0xa9adb2, Enum.Material.Concrete, { anchored = true })
	billboard(pad, "ВЫСТАВКА ТЕХНИКИ · МОДЕЛИ ОТДЕЛЬНО ОТ КАРТЫ", 90, 10, Color3.fromRGB(1, 0.85, 0.5), 60)

	local rows = {
		{ cls = "truck", z = -150, label = "ГРУЗОВИКИ · 28" },
		{ cls = "pickup", z = -60, label = "ПИКАПЫ · 28" },
		{ cls = "gazelle", z = 30, label = "ГАЗЕЛИ И ФУРГОНЫ · 28" },
		{ cls = "car", z = 120, label = "ЛЕГКОВЫЕ · 28" },
	}
	for _, row in ipairs(rows) do
		local list = {}
		for _, v in ipairs(Catalog.vehicles) do if v.cls == row.cls then table.insert(list, v) end end
		local signPart = part(folder, "RowSign", Vector3.new(2, 2, 2), CFrame.new(C.X - U(350), 8, C.Z + U(row.z)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
		billboard(signPart, row.label, 34, 6, Color3.new(1, 1, 1), 8)
		for i, spec in ipairs(list) do
			local m = Builder.BuildVehicle(spec, { driveable = false })
			local pos = Vector3.new(C.X + U(-330 + (i - 1) * 24.5), 0, C.Z + U(row.z))
			Builder.PivotOnGround(m, pos, math.rad(90), 1.4)
			m.Parent = folder
		end
		print("[TT] Выставка: ряд " .. row.label .. " готов")
	end

	-- граждане R15 на подиумах
	local signPart = part(folder, "CitizenSign", Vector3.new(2, 2, 2), CFrame.new(C.X, 8, C.Z + U(215)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(signPart, "ГРАЖДАНЕ · R15 · 48 МОДЕЛЕЙ", 36, 6, Color3.fromRGB(0.5, 1, 0.7), 10)
	for i, cs in ipairs(Catalog.citizens) do
		local m = Builder.BuildCitizen(cs, { static = true })
		local col = (i - 1) % 24
		local rowZ = i <= 24 and 188 or 222
		local pos = Vector3.new(C.X + U(-345 + col * 29), 0, C.Z + U(rowZ))
		Builder.PivotOnGround(m, pos, math.pi, 2.4)
		m.Parent = folder
		local pod = part(folder, "Podium", Vector3.new(2, U(2.2), U(2.2)), CFrame.new(pos.X, 1.4, pos.Z) * CFrame.Angles(0, 0, math.rad(90)), 0x2b2f34, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
		local hp = m.PrimaryPart
		if hp then billboard(hp, cs.name, 7, 1.4, Color3.new(1, 1, 1), 5) end
	end
	print("[TT] Выставка: 48 граждан R15 готовы")

	-- грузовой двор (все 20 грузов)
	local glab = part(folder, "CargoSign", Vector3.new(2, 2, 2), CFrame.new(C.X + U(430), 8, C.Z - U(120)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(glab, "ВСЕ ВИДЫ ГРУЗА · 20", 32, 5.5, Color3.fromRGB(0.55, 0.8, 1), 9)
	for i, cargo in ipairs(Catalog.cargo) do
		local m = Builder.BuildCargo(cargo)
		anchorAll(m)
		local pos = Vector3.new(C.X + U(360 + (i - 1) % 5 * 34), 0, C.Z + U(-150 + math.floor((i - 1) / 5) * 34))
		Builder.PivotOnGround(m, pos, ((i - 1) % 4) * 0.3, 1.4)
		m.Parent = folder
		local rp = m.PrimaryPart
		if rp then billboard(rp, cargo.name, 13, 2.4, Color3.new(1, 1, 1), 10) end
	end
	print("[TT] Выставка: 20 грузов готовы")

	-- прицепы (12)
	local tlab = part(folder, "TrailerSign", Vector3.new(2, 2, 2), CFrame.new(C.X + U(430), 8, C.Z + U(110)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(tlab, "ПРИЦЕПЫ · 12", 28, 5, Color3.fromRGB(1, 0.85, 0.5), 9)
	for i, tr in ipairs(Catalog.trailers) do
		local m = Builder.BuildTrailer(tr, { display = true })
		local pos = Vector3.new(C.X + U(350 + (i - 1) % 6 * 40), 0, C.Z + U(80 + math.floor((i - 1) / 6) * 44))
		Builder.PivotOnGround(m, pos, math.rad(90), 1.4)
		m.Parent = folder
		local rp = m.PrimaryPart
		if rp then billboard(rp, tr.name, 14, 2.4, Color3.new(1, 1, 1), 11) end
	end
	print("[TT] Выставка: 12 прицепов готовы")

	-- стена колёс + стенд аксессуаров
	local wlab = part(folder, "WheelSign", Vector3.new(2, 2, 2), CFrame.new(C.X - U(430), 10, C.Z - U(160)), 0xffffff, Enum.Material.SmoothPlastic, { anchored = true, transparency = 1, collide = false })
	billboard(wlab, "КОЛЁСА 12 · АКСЕССУАРЫ 16 · АПГРЕЙДЫ ОФИСА 6", 44, 6, Color3.fromRGB(1, 0.72, 0.85), 10)
	part(folder, "WheelWall", Vector3.new(U(150), U(10), 3), CFrame.new(C.X - U(430), U(5), C.Z - U(185)), 0x2b2f34, Enum.Material.Metal, { anchored = true })
	for i, wh in ipairs(Catalog.wheels) do
		local r = U(math.clamp(0.22 + wh.size * 0.016, 0.34, 0.64))
		local x = C.X + U(-495 + (i - 1) * 11.5)
		local tire = part(folder, "Wheel_" .. wh.id, Vector3.new(U(0.34), r * 2, r * 2), CFrame.new(x, U(6.5), C.Z - U(182)), 0x17181a, Enum.Material.SmoothPlastic, { anchored = true, shape = Enum.PartType.Cylinder })
		part(folder, "WheelRim_" .. wh.id, Vector3.new(U(0.4), r * 1.1, r * 1.1), CFrame.new(x, U(6.5), C.Z - U(182)), wh.color, Enum.Material.Metal, { anchored = true, shape = Enum.PartType.Cylinder })
		billboard(tire, wh.name, 11, 2, Color3.new(1, 1, 1), r + 3)
	end
	local accCols = { 0xf2b544, 0x2b5fb3, 0xd8432b, 0x57d977, 0xe8e8e6 }
	for i, a in ipairs(Catalog.accessories) do
		local x = C.X + U(-495 + (i - 1) % 8 * 18)
		local z = C.Z + U(-175 + math.floor((i - 1) / 8) * 12)
		local bx = part(folder, "Acc_" .. a.id, Vector3.new(U(6), U(3), U(2)), CFrame.new(x, U(2 + math.floor((i - 1) / 8) * 4), z), accCols[(i - 1) % #accCols + 1], Enum.Material.SmoothPlastic, { anchored = true })
		billboard(bx, a.name, 11, 2, Color3.new(1, 1, 1), 5)
	end
	-- макеты уровней офиса
	for i, off in ipairs(Catalog.office) do
		local x = C.X + U(-495 + (i - 1) * 24)
		local z = C.Z + U(-120)
		local hgt = U(8 + i * 5)
		local bld = part(folder, "OfficeMock_" .. i, Vector3.new(U(16), hgt, U(12)), CFrame.new(x, hgt / 2 + 1.4, z), 0xcfc8ba, Enum.Material.Concrete, { anchored = true })
		billboard(bld, "ОФИС " .. off.level .. ": " .. off.name, 15, 2.6, Color3.fromRGB(1, 0.85, 0.5), hgt / 2 + 5)
	end
	print("[TT] Выставка: колёса, аксессуары и офисы готовы")
end

return Builder

]==========]
local GAMESERVER_SRC = [==========[
-- GameServer: сервер игры «Транспортный Тайкун» (Roblox).
-- Ставит: карту и выставку (Builder.BuildWorld), граждан R15, участки
-- игроков, деньги/DataStore, заказы между городами, магазин техники,
-- прицепы/колёса/аксессуары, заправку и ремонт.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local SSS = game:GetService("ServerScriptService")
local WS = game:GetService("Workspace")
local DSS = game:GetService("DataStoreService")
local Lighting = game:GetService("Lighting")

local Catalog = require(RS:WaitForChild("TT_Shared"):WaitForChild("Catalog"))
local Builder = require(SSS:WaitForChild("TT_Modules"):WaitForChild("Builder"))

local S = 3.4
local DIST_DIV = 17 -- студии -> «километры» (как в браузерной версии)
local FUEL_PRICE = 58
local REPAIR_PRICE = 900

Lighting.ClockTime = 9.6
Lighting.Brightness = 2
Lighting.FogEnd = 5200

local specById, cargoById, trailerById, wheelById, accById = {}, {}, {}, {}, {}
for _, v in ipairs(Catalog.vehicles) do specById[v.id] = v end
for _, c in ipairs(Catalog.cargo) do cargoById[c.id] = c end
for _, t in ipairs(Catalog.trailers) do trailerById[t.id] = t end
for _, w in ipairs(Catalog.wheels) do wheelById[w.id] = w end
for _, a in ipairs(Catalog.accessories) do accById[a.id] = a end

-- готовый .rbxlx содержит статичное превью (TT_PreviewMap + выставка в Workspace):
-- при запуске заменяем его живой постройкой Builder, чтобы не было дублей
for _, nm in ipairs({ "TT_PreviewMap", "TransportTycoon_Models" }) do
	local old = WS:FindFirstChild(nm)
	if old then old:Destroy() end
end

print("[TT] Строим карту и выставку техники…")
local okWorld, errWorld = pcall(function() Builder.BuildWorld() end)
if not okWorld then warn("[TT] Ошибка построения мира: " .. tostring(errWorld)) end

-- выставка техники — в фоне, чтобы игра стартовала сразу после карты
task.defer(function()
	local okDepot, errDepot = pcall(function() Builder.BuildDepot() end)
	if okDepot then
		print("[TT] Выставка техники построена.")
	else
		warn("[TT] Ошибка выставки: " .. tostring(errDepot))
	end
end)

-- граждане ходят по своим городам
local citFolder = Instance.new("Folder"); citFolder.Name = "TT_Citizens"; citFolder.Parent = WS
task.defer(function()
	for _, cs in ipairs(Catalog.citizens) do
		local city = Builder.Cities[cs.homeCity] or Builder.Cities.volzhsk
		local cp = Builder.cityPos(city)
		local m = Builder.BuildCitizen(cs, { static = false })
		local ang = math.random() * math.pi * 2
		local dist = math.random(60, 700)
		local pos = Vector3.new(cp.X + math.cos(ang) * dist, 0, cp.Z + math.sin(ang) * dist)
		Builder.PivotOnGround(m, pos, math.random() * math.pi * 2, 0.6)
		m:SetAttribute("TT_SpawnPos", pos)
		m.PrimaryPart:SetAttribute("TT_Static", false)
		m.Parent = citFolder
	end
	print("[TT] Спавнено граждан: " .. #Catalog.citizens)
end)

-- ---------------- Ремоты ----------------
local remotes = Instance.new("Folder"); remotes.Name = "TT_Remotes"; remotes.Parent = RS
local function mkEvent(name)
	local e = Instance.new("RemoteEvent"); e.Name = name; e.Parent = remotes; return e
end
local function mkFunc(name)
	local f = Instance.new("RemoteFunction"); f.Name = name; f.Parent = remotes; return f
end
local evNotify = mkEvent("TT_Notify")
local fnGetData = mkFunc("TT_GetData")
local fnGetBoard = mkFunc("TT_GetBoard")
local evAccept = mkEvent("TT_AcceptOrder")
local evBuyVehicle = mkEvent("TT_BuyVehicle")
local evSelectVehicle = mkEvent("TT_SelectVehicle")
local evSellVehicle = mkEvent("TT_SellVehicle")
local evBuyTrailer = mkEvent("TT_BuyTrailer")
local evEquipTrailer = mkEvent("TT_EquipTrailer")
local evBuyWheel = mkEvent("TT_BuyWheel")
local evToggleAcc = mkEvent("TT_ToggleAcc")
local evRepaint = mkEvent("TT_Repaint")
local evOffice = mkEvent("TT_OfficeUpgrade")
local evTow = mkEvent("TT_Tow")

-- ---------------- Данные игроков ----------------
local STORE_NAME = "TT_RobloxTycoon_v1"
local store = nil
pcall(function() store = DSS:GetDataStore(STORE_NAME) end)
local storeWarned = false

local function defaultData()
	return {
		money = Catalog.tuning.startMoney,
		rep = 0, delivered = 0, office = 0,
		vehicles = { { specId = Catalog.tuning.starterVehicleId, paint = specById[Catalog.tuning.starterVehicleId].paint, wheelsId = nil, acc = {}, trailerId = nil } },
		trailersOwned = {}, wheelsOwned = {},
		selected = Catalog.tuning.starterVehicleId,
	}
end
local playerData = {} -- [Player] = data
local spawned = {} -- [Player] = { [specId] = Model }
local trailerModels = {} -- [Player] = { [specId] = Model }
local cargoModels = {} -- [Player] = Model (активный груз)
local boards = {} -- [Player] = { orders }
local activeOrders = {} -- [Player] = order
local orderCounter = 0
local prevSpeed = {} -- [Model] = number (для повреждений)
local syncEntries, updateLeaderstats -- forward-объявления (определения ниже)

local function savePlayer(player, silent)
	local data = playerData[player]; if not data then return end
	syncEntries(player)
	if store then
		local okpc, err = pcall(function()
			store:SetAsync("Player_" .. player.UserId, data)
		end)
		if not okpc and not silent then warn("[TT] DataStore save failed: " .. tostring(err)) end
	else
		if not storeWarned then
			storeWarned = true
			warn("[TT] DataStore недоступен (в Studio включите Game Settings -> Security -> Enable Studio Access to API Services). Прогресс хранится только в памяти сервера.")
		end
	end
end

local function loadPlayer(player)
	local data = defaultData()
	if store then
		local okpc, saved = pcall(function() return store:GetAsync("Player_" .. player.UserId) end)
		if okpc and type(saved) == "table" and saved.vehicles and #saved.vehicles > 0 then
			data = saved
		end
	end
	-- нормализация старых/частичных сейвов
	data.money = data.money or Catalog.tuning.startMoney
	data.rep = data.rep or 0; data.delivered = data.delivered or 0; data.office = data.office or 0
	data.trailersOwned = data.trailersOwned or {}
	data.wheelsOwned = data.wheelsOwned or {}
	for _, e in ipairs(data.vehicles) do
		e.acc = e.acc or {}; e.fuel = e.fuel or 50; e.damage = e.damage or 0
		e.paint = e.paint or (specById[e.specId] and specById[e.specId].paint) or 0xffffff
	end
	local selOk = false
	for _, e in ipairs(data.vehicles) do if e.specId == data.selected then selOk = true break end end
	if not selOk and data.vehicles[1] then data.selected = data.vehicles[1].specId end
	playerData[player] = data
	return data
end

function syncEntries(player)
	local data = playerData[player]; if not data then return end
	local sp = spawned[player]; if not sp then return end
	for _, e in ipairs(data.vehicles) do
		local m = sp[e.specId]
		if m then
			local ch = m:FindFirstChild("Chassis")
			if ch then
				e.fuel = ch:GetAttribute("TT_Fuel") or e.fuel
				e.damage = ch:GetAttribute("TT_Damage") or e.damage
			end
		end
	end
end

local function officeOf(player) return Catalog.office[playerData[player].office + 1] or Catalog.office[1] end
local function levelOf(player) return math.floor(math.sqrt(playerData[player].rep / 120)) + 1 end
local function entryOf(player, specId)
	for _, e in ipairs(playerData[player].vehicles) do if e.specId == specId then return e end end
	return nil
end
local function selectedEntry(player) return entryOf(player, playerData[player].selected) end

local function capacityOf(entry)
	if not entry then return 0 end
	local spec = specById[entry.specId]
	local cap = spec.capacity
	for _, id in ipairs(entry.acc or {}) do
		if id == "ac_rack" then cap = cap * 1.05 end
		if id == "ac_roofbox" then cap = cap * 1.08 end
	end
	if entry.trailerId and trailerById[entry.trailerId] then cap = cap + trailerById[entry.trailerId].cap end
	return cap
end
local function cargoFits(cargo, entry)
	if not entry or cargo.mass > capacityOf(entry) then return false end
	local spec = specById[entry.specId]
	for _, k in ipairs(spec.cargoKinds or {}) do if k == cargo.kind then return true end end
	if entry.trailerId and trailerById[entry.trailerId] then
		for _, k in ipairs(trailerById[entry.trailerId].kinds) do if k == cargo.kind then return true end end
	end
	return false
end

local function notify(player, text, kind)
	evNotify:FireClient(player, text, kind or "info")
end

local function plotIndexFor(player)
	if #Builder.Plots == 0 then return 1 end
	return ((player.UserId % #Builder.Plots) + #Builder.Plots) % #Builder.Plots + 1
end
local function slotPosFor(player, entryIndex)
	local plot = Builder.Plots[plotIndexFor(player)]
	if not plot then return Vector3.new(0, 3, 2400) end
	local slot = plot.slots[((entryIndex - 1) % #plot.slots) + 1]
	local row = math.floor((entryIndex - 1) / #plot.slots)
	return slot + Vector3.new(0, row * 120, row * 160)
end

local function destroySpawned(player, specId)
	spawned[player] = spawned[player] or {}
	trailerModels[player] = trailerModels[player] or {}
	local m = spawned[player][specId]
	if m then m:Destroy(); spawned[player][specId] = nil; prevSpeed[m] = nil end
	local tm = trailerModels[player][specId]
	if tm then tm:Destroy(); trailerModels[player][specId] = nil end
end

local function spawnTrailerFor(player, entry, vehModel)
	trailerModels[player] = trailerModels[player] or {}
	local old = trailerModels[player][entry.specId]
	if old then old:Destroy(); trailerModels[player][entry.specId] = nil end
	if not entry.trailerId then return nil end
	local tr = trailerById[entry.trailerId]; if not tr then return nil end
	local spec = specById[entry.specId]
	local tm = Builder.BuildTrailer(tr, {})
	local chassis = vehModel:FindFirstChild("Chassis") or vehModel.PrimaryPart
	local backPos = chassis.Position + chassis.CFrame.LookVector * -(spec.len * S / 2 + tr.len * S / 2 + 14)
	Builder.PivotOnGround(tm, Vector3.new(backPos.X, 0, backPos.Z), math.atan2(-chassis.CFrame.LookVector.X, -chassis.CFrame.LookVector.Z), 1.0)
	local tow = Instance.new("ObjectValue"); tow.Name = "TowedBy"; tow.Value = vehModel; tow.Parent = tm
	tm.Parent = WS
	trailerModels[player][entry.specId] = tm
	return tm
end

local function spawnVehicleFor(player, entry, preserveCF)
	spawned[player] = spawned[player] or {}
	local spec = specById[entry.specId]; if not spec then return nil end
	local m = Builder.BuildVehicle(spec, {
		driveable = true, paint = entry.paint, wheelsId = entry.wheelsId,
		accessories = entry.acc or {}, fuel = entry.fuel, damage = entry.damage,
	})
	if preserveCF then
		m:PivotTo(preserveCF)
	else
		local idx = 1
		for i, e in ipairs(playerData[player].vehicles) do if e == entry then idx = i break end end
		Builder.PivotOnGround(m, slotPosFor(player, idx), math.pi, 1.0)
	end
	m.Parent = WS
	spawned[player][entry.specId] = m
	if entry.trailerId then spawnTrailerFor(player, entry, m) end
	return m
end

local function rebuildSelected(player, why)
	local data = playerData[player]
	local entry = selectedEntry(player); if not entry then return end
	local order = activeOrders[player]
	if order and order.state == "deliver" and order.vehSpecId == entry.specId then
		notify(player, "Сначала довезите груз — тюнинг с грузом запрещён.", "bad") return
	end
	local old = spawned[player] and spawned[player][entry.specId]
	local cf = old and (old.PrimaryPart and old.PrimaryPart.CFrame) or nil
	syncEntries(player)
	destroySpawned(player, entry.specId)
	spawnVehicleFor(player, entry, cf)
	notify(player, why or "Машина пересобрана.", "good")
end

local function cityOfPos(pos)
	local best, bd = nil, math.huge
	for id, city in pairs(Builder.Cities) do
		local cp = Builder.cityPos(city)
		local d = (Vector3.new(pos.X, 0, pos.Z) - cp).Magnitude
		if d < bd then bd = d; best = city end
	end
	return best
end

local function genBoard(player)
	local data = playerData[player]
	local entry = selectedEntry(player)
	local char = player.Character
	local focus = char and char.PrimaryPart and char.PrimaryPart.Position or Vector3.new(0, 0, 2400)
	if spawned[player] and spawned[player][data.selected] then
		local pp = spawned[player][data.selected].PrimaryPart
		if pp then focus = pp.Position end
	end
	local here = cityOfPos(focus)
	local pool = {}
	for _, c in ipairs(Catalog.cargo) do if cargoFits(c, entry) then table.insert(pool, c) end end
	if #pool == 0 then pool = Catalog.cargo end
	local off = officeOf(player)
	local list = {}
	local cityIds = {}
	for id in pairs(Builder.Cities) do if id ~= here.id then table.insert(cityIds, id) end end
	for i = 1, 4 do
		local dest = Builder.Cities[cityIds[math.random(#cityIds)]]
		local hp = Builder.cityPos(here); local dp = Builder.cityPos(dest)
		local distStuds = (dp - hp).Magnitude
		local tries = 0
		while distStuds / DIST_DIV > off.maxKm and tries < 6 do
			dest = Builder.Cities[cityIds[math.random(#cityIds)]]
			distStuds = (hp - Builder.cityPos(dest)).Magnitude
			tries = tries + 1
		end
		local cargo = pool[math.random(#pool)]
		local distKm = distStuds / DIST_DIV
		local pay = math.floor(cargo.payKm * distKm * (1 + off.payBonus) * math.random(90, 120) / 100)
		orderCounter = orderCounter + 1
		table.insert(list, {
			id = tostring(player.UserId) .. "-" .. orderCounter,
			cargoId = cargo.id, from = here.id, to = dest.id,
			distKm = math.floor(distKm), pay = pay,
			deadlineSec = math.max(180, math.floor(distStuds / 8)),
			vehSpecId = data.selected,
		})
	end
	boards[player] = list
	return list
end

local function cleanCargo(player)
	if cargoModels[player] then cargoModels[player]:Destroy(); cargoModels[player] = nil end
end

local function attachCargo(player, order)
	cleanCargo(player)
	local entry = entryOf(player, order.vehSpecId); if not entry then return end
	local veh = spawned[player] and spawned[player][order.vehSpecId]; if not veh then return end
	local cargo = cargoById[order.cargoId]
	local spec = specById[order.vehSpecId]
	local useTrailer = entry.trailerId and trailerModels[player] and trailerModels[player][order.vehSpecId]
		and not (function() for _, k in ipairs(spec.cargoKinds or {}) do if k == cargo.kind then return true end end return false end)()
		and (function() for _, k in ipairs(trailerById[entry.trailerId].kinds) do if k == cargo.kind then return true end end return false end)()
	local m = Builder.BuildCargo(cargo)
	if useTrailer then
		local tm = trailerModels[player][order.vehSpecId]
		local root = tm.PrimaryPart
		local bedLocal = root:GetAttribute("TT_BedLocal") or Vector3.new(0, 4, 0)
		m:PivotTo(root.CFrame * CFrame.new(bedLocal))
		local w = Instance.new("WeldConstraint"); w.Part0 = root; w.Part1 = m.PrimaryPart; w.Parent = m.PrimaryPart
	else
		local chassis = veh:FindFirstChild("Chassis") or veh.PrimaryPart
		local bedLocal = chassis:GetAttribute("TT_BedLocal") or Vector3.new(0, 4, 0)
		m:PivotTo(chassis.CFrame * CFrame.new(bedLocal))
		local w = Instance.new("WeldConstraint"); w.Part0 = chassis; w.Part1 = m.PrimaryPart; w.Parent = m.PrimaryPart
	end
	m.Parent = WS
	cargoModels[player] = m
end

local function completeOrder(player)
	local order = activeOrders[player]; if not order then return end
	syncEntries(player)
	local data = playerData[player]
	local entry = entryOf(player, order.vehSpecId)
	local pay = order.pay
	if order.late then pay = math.floor(pay * 0.8) end
	if entry then pay = pay - math.floor(order.pay * math.clamp(entry.damage or 0, 0, 100) / 100 * 0.5) end
	if order.timeLeft and order.timeLeft > 60 then pay = pay + math.floor(order.pay * 0.1) end
	pay = math.max(100, pay)
	data.money = data.money + pay
	data.delivered = data.delivered + 1
	data.rep = data.rep + 12 + math.floor(order.distKm / 40)
	cleanCargo(player)
	notify(player, "Доставлено! Оплата " .. pay .. " ₽. Заказ завершён.", "good")
	activeOrders[player] = nil
	boards[player] = nil
	updateLeaderstats(player)
	savePlayer(player, true)
end

function updateLeaderstats(player)
	local ls = player:FindFirstChild("leaderstats"); if not ls then return end
	local data = playerData[player]
	if ls:FindFirstChild("Money") then ls.Money.Value = data.money end
	if ls:FindFirstChild("Level") then ls.Level.Value = levelOf(player) end
	if ls:FindFirstChild("Доставки") then ls["Доставки"].Value = data.delivered end
end

-- ---------------- Ремот-обработчики ----------------
local function dataSnapshot(player)
	syncEntries(player)
	local data = playerData[player]
	local vehs = {}
	for _, e in ipairs(data.vehicles) do
		table.insert(vehs, {
			specId = e.specId, paint = e.paint, wheelsId = e.wheelsId,
			acc = table.clone(e.acc or {}), trailerId = e.trailerId,
			fuel = math.floor(e.fuel or 0), damage = math.floor(e.damage or 0),
		})
	end
	return {
		money = data.money, rep = data.rep, delivered = data.delivered,
		office = data.office, level = levelOf(player), selected = data.selected,
		vehicles = vehs, trailersOwned = table.clone(data.trailersOwned or {}),
		wheelsOwned = table.clone(data.wheelsOwned or {}),
		activeOrder = activeOrders[player],
	}
end
fnGetData.OnServerInvoke = function(player) return dataSnapshot(player) end
fnGetBoard.OnServerInvoke = function(player)
	if not boards[player] then genBoard(player) end
	return boards[player]
end

evAccept.OnServerEvent:Connect(function(player, orderId)
	local list = boards[player]
	if not list then genBoard(player); list = boards[player] end
	local found = nil
	for _, o in ipairs(list) do if o.id == orderId then found = o break end end
	if not found then notify(player, "Заказ не найден — обновите доску.", "bad") return end
	if activeOrders[player] then notify(player, "Сначала завершите текущий заказ.", "bad") return end
	local entry = entryOf(player, found.vehSpecId)
	if not entry then notify(player, "Выберите машину в гараже.", "bad") return end
	if not cargoFits(cargoById[found.cargoId], entry) then notify(player, "Машина не подходит под этот груз.", "bad") return end
	activeOrders[player] = {
		id = found.id, cargoId = found.cargoId, from = found.from, to = found.to,
		pay = found.pay, distKm = found.distKm, deadlineSec = found.deadlineSec,
		vehSpecId = found.vehSpecId, state = "pickup", timeLeft = found.deadlineSec, late = false,
	}
	notify(player, "Заказ принят: " .. cargoById[found.cargoId].name .. " → " .. Builder.Cities[found.to].name .. ". Езжайте на склад в " .. Builder.Cities[found.from].name .. ".", "info")
end)

evBuyVehicle.OnServerEvent:Connect(function(player, specId)
	local data = playerData[player]; local spec = specById[tostring(specId)]
	if not data or not spec then return end
	if entryOf(player, spec.id) then notify(player, "Такая машина уже есть.", "bad") return end
	if data.money < spec.price then notify(player, "Не хватает денег.", "bad") return end
	if #data.vehicles >= officeOf(player).slots then notify(player, "Гараж полон — улучшайте офис.", "bad") return end
	data.money = data.money - spec.price
	local entry = { specId = spec.id, paint = spec.paint, wheelsId = nil, acc = {}, trailerId = nil, fuel = spec.tank * 0.6, damage = 0 }
	table.insert(data.vehicles, entry)
	data.selected = spec.id
	spawnVehicleFor(player, entry)
	notify(player, "Куплена: " .. spec.name .. ". Стоит на вашем участке.", "good")
	updateLeaderstats(player); savePlayer(player, true)
end)

evSelectVehicle.OnServerEvent:Connect(function(player, specId)
	local data = playerData[player]; if not data then return end
	local entry = entryOf(player, tostring(specId))
	if not entry then return end
	data.selected = entry.specId
	spawned[player] = spawned[player] or {}
	if not spawned[player][entry.specId] then spawnVehicleFor(player, entry) end
	notify(player, "Выбрана машина: " .. specById[entry.specId].name, "info")
	savePlayer(player, true)
end)

evSellVehicle.OnServerEvent:Connect(function(player, specId)
	local data = playerData[player]; if not data then return end
	if #data.vehicles <= 1 then notify(player, "Нельзя продать последнюю машину.", "bad") return end
	local entry = entryOf(player, tostring(specId)); if not entry then return end
	syncEntries(player)
	destroySpawned(player, entry.specId)
	for i, e in ipairs(data.vehicles) do if e == entry then table.remove(data.vehicles, i) break end end
	if data.selected == entry.specId then data.selected = data.vehicles[1].specId end
	local gain = math.floor(specById[entry.specId].price * 0.6)
	data.money = data.money + gain
	notify(player, "Продана за " .. gain .. " ₽.", "info")
	updateLeaderstats(player); savePlayer(player, true)
end)

evBuyTrailer.OnServerEvent:Connect(function(player, trailerId)
	local data = playerData[player]; local tr = trailerById[tostring(trailerId)]
	if not data or not tr then return end
	if data.money < tr.price then notify(player, "Не хватает денег.", "bad") return end
	if table.find(data.trailersOwned or {}, tr.id) then notify(player, "Такой прицеп уже куплен.", "bad") return end
	local bao = activeOrders[player]
	if bao and bao.state == "deliver" then notify(player, "Сначала довезите груз.", "bad") return end
	data.money = data.money - tr.price
	table.insert(data.trailersOwned, tr.id)
	local entry = selectedEntry(player)
	if entry then
		entry.trailerId = tr.id
		local veh = spawned[player] and spawned[player][entry.specId]
		if veh then spawnTrailerFor(player, entry, veh) end
	end
	notify(player, "Прицеп куплен и прицеплен: " .. tr.name, "good")
	updateLeaderstats(player); savePlayer(player, true)
end)

evEquipTrailer.OnServerEvent:Connect(function(player, trailerId)
	local data = playerData[player]; if not data then return end
	local entry = selectedEntry(player); if not entry then return end
	if trailerId == nil or trailerId == "" then
		entry.trailerId = nil
		local tm = trailerModels[player] and trailerModels[player][entry.specId]
		if tm then tm:Destroy(); trailerModels[player][entry.specId] = nil end
		if cargoModels[player] and activeOrders[player] and activeOrders[player].state == "deliver" then
			cleanCargo(player)
			activeOrders[player].state = "pickup"
			notify(player, "Прицеп отцеплен — груз остался на складе, заберите снова.", "bad")
		end
	else
		local tr = trailerById[tostring(trailerId)]
		if not tr or not table.find(data.trailersOwned or {}, tr.id) then notify(player, "Прицеп не куплен.", "bad") return end
		local eao = activeOrders[player]
		if eao and eao.state == "deliver" then notify(player, "Сначала довезите груз.", "bad") return end
		entry.trailerId = tr.id
		local veh = spawned[player] and spawned[player][entry.specId]
		if veh then spawnTrailerFor(player, entry, veh) end
	end
	savePlayer(player, true)
end)

evBuyWheel.OnServerEvent:Connect(function(player, wheelId)
	local data = playerData[player]; local w = wheelById[tostring(wheelId)]
	if not data or not w then return end
	if data.money < w.price then notify(player, "Не хватает денег.", "bad") return end
	data.money = data.money - w.price
	if not table.find(data.wheelsOwned or {}, w.id) then table.insert(data.wheelsOwned, w.id) end
	local entry = selectedEntry(player)
	if entry then entry.wheelsId = w.id end
	notify(player, "Установлены колёса: " .. w.name, "good")
	updateLeaderstats(player); savePlayer(player, true)
	rebuildSelected(player, "Колёса установлены.")
end)

evToggleAcc.OnServerEvent:Connect(function(player, accId)
	local data = playerData[player]; local a = accById[tostring(accId)]
	if not data or not a then return end
	local entry = selectedEntry(player); if not entry then return end
	entry.acc = entry.acc or {}
	local idx = table.find(entry.acc, a.id)
	if idx then
		table.remove(entry.acc, idx)
		notify(player, "Снято: " .. a.name, "info")
	else
		if data.money < a.price then notify(player, "Не хватает денег.", "bad") return end
		data.money = data.money - a.price
		table.insert(entry.acc, a.id)
		notify(player, "Установлено: " .. a.name, "good")
		updateLeaderstats(player)
	end
	savePlayer(player, true)
	rebuildSelected(player, "Аксессуар " .. a.name .. (idx and " снят." or " установлен."))
end)

evRepaint.OnServerEvent:Connect(function(player, hex)
	local data = playerData[player]; if not data then return end
	local entry = selectedEntry(player); if not entry then return end
	if data.money < 5000 then notify(player, "Перекраска стоит 5 000 ₽.", "bad") return end
	data.money = data.money - 5000
	entry.paint = tonumber(hex) or entry.paint
	notify(player, "Машина перекрашена.", "good")
	updateLeaderstats(player); savePlayer(player, true)
	rebuildSelected(player, "Новая краска!")
end)

evOffice.OnServerEvent:Connect(function(player)
	local data = playerData[player]; if not data then return end
	local next = Catalog.office[data.office + 2]
	if not next then notify(player, "Штаб-квартира уже построена!", "good") return end
	if data.money < next.cost then notify(player, "Не хватает денег на улучшение офиса.", "bad") return end
	data.money = data.money - next.cost
	data.office = data.office + 1
	boards[player] = nil
	notify(player, "Офис улучшен: «" .. next.name .. "»! Гараж: " .. next.slots .. " машин.", "good")
	updateLeaderstats(player); savePlayer(player, true)
end)

evTow.OnServerEvent:Connect(function(player)
	local data = playerData[player]; if not data or data.money < 3000 then notify(player, "Эвакуатор стоит 3 000 ₽.", "bad") return end
	local entry = selectedEntry(player); if not entry then return end
	local veh = spawned[player] and spawned[player][entry.specId]
	if not veh then return end
	local chassis = veh:FindFirstChild("Chassis"); if not chassis then return end
	local best, bd = nil, math.huge
	for _, gz in ipairs(Builder.GasZones) do
		local d = (gz.Position - chassis.Position).Magnitude
		if d < bd then bd = d; best = gz end
	end
	if not best then return end
	data.money = data.money - 3000
	local target = best.Position + Vector3.new(60, 6, 30)
	veh:PivotTo(CFrame.new(target) * CFrame.Angles(0, math.pi, 0))
	notify(player, "Эвакуатор привёз машину на АЗС.", "info")
	updateLeaderstats(player)
end)

-- ---------------- Промпты: заправка и ремонт ----------------
local function addPrompt(zonePart, actionText, objectText, handler)
	local pr = Instance.new("ProximityPrompt")
	pr.ActionText = actionText; pr.ObjectText = objectText
	pr.MaxActivationDistance = 46; pr.RequiresLineOfSight = false
	pr.Parent = zonePart
	pr.Triggered:Connect(function(player)
		local data = playerData[player]; if not data then return end
		local entry = selectedEntry(player); if not entry then return end
		local veh = spawned[player] and spawned[player][entry.specId]
		if not veh then notify(player, "Ваша машина не заспавнена — выберите её в гараже.", "bad") return end
		local chassis = veh:FindFirstChild("Chassis"); if not chassis then return end
		if (chassis.Position - zonePart.Position).Magnitude > 90 then notify(player, "Подгоните машину вплотную к зоне.", "bad") return end
		handler(player, entry, chassis)
	end)
end
for _, gz in ipairs(Builder.GasZones) do
	addPrompt(gz, "Заправить", "АЗС", function(player, entry, chassis)
		local data = playerData[player]
		local spec = specById[entry.specId]
		local fuel = chassis:GetAttribute("TT_Fuel") or 0
		local need = spec.tank - fuel
		if need < 1 then notify(player, "Бак полон.", "info") return end
		local afford = math.min(need, data.money / FUEL_PRICE)
		if afford < 1 then notify(player, "Не хватает денег на топливо.", "bad") return end
		data.money = data.money - math.floor(afford * FUEL_PRICE)
		chassis:SetAttribute("TT_Fuel", math.min(spec.tank, fuel + afford))
		notify(player, "Заправлено " .. math.floor(afford) .. " л.", "info")
		updateLeaderstats(player); savePlayer(player, true)
	end)
end
for _, rz in ipairs(Builder.RepairZones) do
	addPrompt(rz, "Ремонт", "СТО", function(player, entry, chassis)
		local data = playerData[player]
		local dmg = chassis:GetAttribute("TT_Damage") or 0
		if dmg < 1 then notify(player, "Машина в порядке.", "info") return end
		local price = data.office >= 3 and 0.7 or 1
		local cost = math.floor(dmg * REPAIR_PRICE * price)
		if data.money < cost then notify(player, "Нужно " .. cost .. " ₽ на ремонт.", "bad") return end
		data.money = data.money - cost
		chassis:SetAttribute("TT_Damage", 0)
		notify(player, "Ремонт выполнен за " .. cost .. " ₽.", "good")
		updateLeaderstats(player); savePlayer(player, true)
	end)
end

-- ---------------- Цикл заказов и повреждений ----------------
task.spawn(function()
	while true do
		task.wait(0.5)
		for player, data in pairs(playerData) do
			-- повреждения по резкой потере скорости
			local sp = spawned[player]
			if sp then
				for specId, m in pairs(sp) do
					local ch = m:FindFirstChild("Chassis")
					if ch then
						local spd = ch.AssemblyLinearVelocity.Magnitude
						local prev = prevSpeed[m]
						if prev and prev - spd > 42 and spd < prev * 0.6 then
							local dmg = ch:GetAttribute("TT_Damage") or 0
							local add = math.clamp((prev - spd) * 0.12, 1, 18)
							ch:SetAttribute("TT_Damage", math.clamp(dmg + add, 0, 100))
							notify(player, "Удар! Повреждения: " .. math.floor(dmg + add) .. "% — заедьте на СТО.", "bad")
						end
						prevSpeed[m] = spd
					end
				end
			end
			local order = activeOrders[player]
			if order then
				if order.state == "deliver" then
					order.timeLeft = (order.timeLeft or order.deadlineSec) - 0.5
					if order.timeLeft <= 0 and not order.late then
						order.late = true
						notify(player, "Время заказа вышло — оплата снижена на 20%, но довезти груз всё ещё можно.", "bad")
					end
				end
				local veh = spawned[player] and spawned[player][order.vehSpecId]
				local chassis = veh and veh:FindFirstChild("Chassis")
				if chassis then
					local targetCityId = order.state == "pickup" and order.from or order.to
					local zone = Builder.CityZones[targetCityId]
					if zone then
						local zp = zone.Position
						local d = math.sqrt((chassis.Position.X - zp.X) ^ 2 + (chassis.Position.Z - zp.Z) ^ 2)
						local spd = chassis.AssemblyLinearVelocity.Magnitude
						if d < 48 and spd < 7 then
							if order.state == "pickup" then
								attachCargo(player, order)
								order.state = "deliver"
								order.timeLeft = order.deadlineSec
								notify(player, "Груз загружен: " .. cargoById[order.cargoId].name .. ". Курс — " .. Builder.Cities[order.to].name .. ".", "info")
							else
								completeOrder(player)
							end
						end
					end
				end
			end
		end
	end
end)

-- ---------------- Подключение игроков ----------------
local function teleportToPlot(player)
	local char = player.Character; if not char then return end
	local plot = Builder.Plots[plotIndexFor(player)]
	local root = char:FindFirstChild("HumanoidRootPart")
	if plot and root then
		root.CFrame = plot.spawn
	end
end

Players.PlayerAdded:Connect(function(player)
	local ls = Instance.new("Folder"); ls.Name = "leaderstats"; ls.Parent = player
	local m = Instance.new("IntValue"); m.Name = "Money"; m.Parent = ls
	local lv = Instance.new("IntValue"); lv.Name = "Level"; lv.Parent = ls
	local dv = Instance.new("IntValue"); dv.Name = "Доставки"; dv.Parent = ls
	loadPlayer(player)
	spawned[player] = {}; trailerModels[player] = {}
	updateLeaderstats(player)
	local entry = selectedEntry(player)
	if entry then task.defer(function() if player.Parent then spawnVehicleFor(player, entry) end end) end
	player.CharacterAdded:Connect(function() task.defer(function() teleportToPlot(player) end) end)
	task.defer(function()
		notify(player, "Добро пожаловать! Ваш участок — у Волжска. Откройте панель «Заказы» и заберите груз на складе.", "info")
	end)
end)

Players.PlayerRemoving:Connect(function(player)
	savePlayer(player)
	if spawned[player] then for _, m in pairs(spawned[player]) do m:Destroy() end end
	if trailerModels[player] then for _, m in pairs(trailerModels[player]) do m:Destroy() end end
	cleanCargo(player)
	playerData[player] = nil; spawned[player] = nil; trailerModels[player] = nil
	boards[player] = nil; activeOrders[player] = nil
end)

game:BindToClose(function()
	for player in pairs(playerData) do savePlayer(player, true) end
end)

task.spawn(function()
	while true do
		task.wait(150)
		for player in pairs(playerData) do savePlayer(player, true) end
	end
end)

print("[TT] GameServer запущен. Удачи на трассах!")

]==========]
local TPL_VEHICLE = [==========[
-- VehicleDrive (шаблон): кладётся Builder внутрь каждой игровой машины.
-- Аркадная физика: LinearVelocity + AlignOrientation из VehicleSeat.
-- Атрибуты машины (ставит Builder на Chassis): TT_TopSpeed (студ/с),
-- TT_Accel (студ/с^2), TT_Cons (л/100 км), TT_Tank (л), TT_Fuel (л),
-- TT_WheelR (радиус колеса, студии), TT_EngineSoundId (необязательно),
-- TT_Driving (false = заглушить, напр. на выставке).
local model = script.Parent
local seat = model:FindFirstChild("DriveSeat", true)
local chassis = model:FindFirstChild("Chassis") or model.PrimaryPart
if not (seat and chassis) then return end

local topSpeed = chassis:GetAttribute("TT_TopSpeed") or 90
local accel = chassis:GetAttribute("TT_Accel") or 26
local cons = chassis:GetAttribute("TT_Cons") or 20
local tank = chassis:GetAttribute("TT_Tank") or 100
local wheelR = chassis:GetAttribute("TT_WheelR") or 1.5
if chassis:GetAttribute("TT_Fuel") == nil then chassis:SetAttribute("TT_Fuel", tank * 0.6) end

local att = Instance.new("Attachment"); att.Name = "DriveAtt"; att.Parent = chassis
local lv = Instance.new("LinearVelocity")
lv.Attachment0 = att; lv.RelativeTo = Enum.UnitSpace.World
lv.MaxForce = 1e6; lv.Parent = chassis; lv.Enabled = false
local ao = Instance.new("AlignOrientation")
ao.Attachment0 = att; ao.RigidityEnabled = true
ao.Parent = chassis; ao.Enabled = false

local function yawOf(cf) return math.atan2(-cf.LookVector.X, -cf.LookVector.Z) end

local spinJoints, steerJoints = {}, {}
for _, d in ipairs(model:GetDescendants()) do
	if d:IsA("Motor6D") then
		if d.Name:sub(1, 4) == "Spin" then table.insert(spinJoints, d)
		elseif d.Name:sub(1, 5) == "Steer" then table.insert(steerJoints, d) end
	end
end

local speed = 0
local yaw = yawOf(chassis.CFrame) -- накопленный курс (AlignOrientation держит корпус ровно)
local spinAngle = 0
local lastPos = chassis.Position
local fuelAccum = 0
local steerVis = 0

local snd = Instance.new("Sound")
snd.Name = "EngineSound"; snd.Looped = true; snd.Volume = 0.35
snd.SoundId = chassis:GetAttribute("TT_EngineSoundId") or ""
snd.Parent = chassis
if snd.SoundId ~= "" then snd:Play() end

game:GetService("RunService").Heartbeat:Connect(function(dt)
	if chassis:GetAttribute("TT_Driving") == false then
		lv.Enabled = false; ao.Enabled = false; speed = 0
		return
	end
	local occ = seat.Occupant
	local throttle, steer = 0, 0
	if occ then
		throttle = seat.ThrottleFloat
		steer = seat.SteerFloat
	end
	local fuel = chassis:GetAttribute("TT_Fuel") or 0
	if fuel <= 0.05 then throttle = 0 end

	-- скорость: разгон/торможение к целевой (S = задний ход до 35% макс.)
	local target = throttle * topSpeed
	if throttle < 0 then target = math.max(target, -topSpeed * 0.35) end
	local rate = accel * ((math.abs(target) > math.abs(speed)) and 1 or 2.6)
	if throttle == 0 then rate = accel * 0.55 end
	if speed < target then speed = math.min(speed + rate * dt, target)
	else speed = math.max(speed - rate * dt, target) end

	-- курс: SteerFloat > 0 = руль вправо (клавиша D). Положительный yaw в Roblox
	-- поворачивает влево, поэтому знак минус; при заднем ходе знак меняется.
	local speedFactor = math.clamp(math.abs(speed) / 45, 0, 1)
	local dirSign = (speed < -0.5) and -1 or 1
	if math.abs(speed) > 0.6 then
		yaw = yaw - steer * 1.35 * speedFactor * dirSign * dt
	end
	steerVis = steerVis + (steer - steerVis) * math.clamp(dt * 8, 0, 1)

	lv.Enabled = true; ao.Enabled = true
	local cf = chassis.CFrame
	local flatLook = Vector3.new(cf.LookVector.X, 0, cf.LookVector.Z)
	if flatLook.Magnitude > 0.01 then flatLook = flatLook.Unit end
	local cur = chassis.AssemblyLinearVelocity
	lv.VectorVelocity = flatLook * speed + Vector3.new(0, cur.Y, 0)
	ao.CFrame = CFrame.new(chassis.Position) * CFrame.Angles(0, yaw, 0)

	-- колёса: вращение всех + поворот передних шарниров
	local dist = (chassis.Position - lastPos).Magnitude
	lastPos = chassis.Position
	-- нос машины смотрит в -Z: качение вперёд = вращение вокруг X с минусом
	spinAngle = spinAngle - (speed * dt) / math.max(0.001, wheelR)
	for _, j in ipairs(spinJoints) do j.Transform = CFrame.Angles(spinAngle, 0, 0) end
	for _, j in ipairs(steerJoints) do j.Transform = CFrame.Angles(0, steerVis * 0.45, 0) end

	-- топливо: пройденные студии -> километры (/17, как в браузерной версии)
	if fuel > 0 and dist > 0 then
		fuelAccum = fuelAccum + dist
		if fuelAccum >= 17 then
			local used = (cons / 100) * (fuelAccum / 17) * (throttle ~= 0 and 1.25 or 0.85)
			chassis:SetAttribute("TT_Fuel", math.max(0, fuel - used))
			fuelAccum = 0
		end
	end

	if snd.SoundId ~= "" then
		snd.PlaybackSpeed = 0.55 + math.clamp(math.abs(speed) / math.max(1, topSpeed), 0, 1) * 1.35 + math.abs(throttle) * 0.12
		if occ and not snd.IsPlaying then snd:Play() end
	end
end)

]==========]
local TPL_CITIZEN = [==========[
-- CitizenAnim (шаблон): кладётся Builder в модель гражданина R15.
-- Анимация ходьбы через Motor6D.Transform (без Animate-скрипта Roblox)
-- + простой wander-AI вокруг точки спауна.
-- Атрибуты HumanoidRootPart: TT_Static (true = стоит на выставке, не ходит),
-- TT_WalkSpeed (студ/с). Атрибут модели TT_SpawnPos задаёт Builder.
local model = script.Parent
local hum = model:FindFirstChildOfClass("Humanoid")
local root = model:FindFirstChild("HumanoidRootPart")
if not (hum and root) then return end

local J = {}
for _, name in ipairs({
	"LeftShoulder", "RightShoulder", "LeftElbow", "RightElbow",
	"LeftHip", "RightHip", "LeftKnee", "RightKnee", "Waist", "Neck",
}) do
	local j = model:FindFirstChild(name, true)
	if j and j:IsA("Motor6D") then J[name] = j end
end

local isStatic = root:GetAttribute("TT_Static") == true
local walkSpeed = root:GetAttribute("TT_WalkSpeed") or 7
hum.WalkSpeed = walkSpeed
local spawnPos = model:GetAttribute("TT_SpawnPos") or root.Position

local phase = math.random() * 6.28
local waitTime = math.random() * 3
local targetPos = nil

task.spawn(function()
	while model.Parent do
		if isStatic then
			task.wait(1)
		else
			task.wait(math.random(2, 5))
			if model.Parent and hum.Health > 0 then
				local ang = math.random() * math.pi * 2
				local dist = math.random(30, 320)
				local homePos = model:GetAttribute("TT_SpawnPos") or spawnPos
				local p = homePos + Vector3.new(math.cos(ang) * dist, 0, math.sin(ang) * dist)
				targetPos = p
				hum:MoveTo(Vector3.new(p.X, root.Position.Y, p.Z))
			end
		end
	end
end)

game:GetService("RunService").Heartbeat:Connect(function(dt)
	if not model.Parent then return end
	local vel = root.AssemblyLinearVelocity
	local flat = Vector3.new(vel.X, 0, vel.Z).Magnitude
	local moving = flat > 0.6 and hum.MoveDirection.Magnitude > 0.02
	if moving then
		phase = phase + dt * flat * 1.15
		local s = math.sin(phase)
		if J.LeftHip then J.LeftHip.Transform = CFrame.Angles(s * 0.55, 0, 0) end
		if J.RightHip then J.RightHip.Transform = CFrame.Angles(-s * 0.55, 0, 0) end
		if J.LeftKnee then J.LeftKnee.Transform = CFrame.Angles(math.max(0, -math.sin(phase - 0.7)) * 0.75, 0, 0) end
		if J.RightKnee then J.RightKnee.Transform = CFrame.Angles(math.max(0, math.sin(phase - 0.7)) * 0.75, 0, 0) end
		if J.LeftShoulder then J.LeftShoulder.Transform = CFrame.Angles(-s * 0.45, 0, 0) end
		if J.RightShoulder then J.RightShoulder.Transform = CFrame.Angles(s * 0.45, 0, 0) end
		if J.LeftElbow then J.LeftElbow.Transform = CFrame.Angles(-0.35, 0, 0) end
		if J.RightElbow then J.RightElbow.Transform = CFrame.Angles(-0.35, 0, 0) end
	else
		-- покой: лёгкое дыхание и взгляд по сторонам
		local t = os.clock()
		if J.Waist then J.Waist.Transform = CFrame.Angles(math.sin(t * 1.3) * 0.03, 0, 0) end
		if J.Neck then J.Neck.Transform = CFrame.Angles(0, math.sin(t * 0.4) * 0.18, 0) end
		if J.LeftHip then J.LeftHip.Transform = CFrame.identity end
		if J.RightHip then J.RightHip.Transform = CFrame.identity end
		if J.LeftKnee then J.LeftKnee.Transform = CFrame.identity end
		if J.RightKnee then J.RightKnee.Transform = CFrame.identity end
		if J.LeftShoulder then J.LeftShoulder.Transform = CFrame.Angles(0, 0, 0.06) end
		if J.RightShoulder then J.RightShoulder.Transform = CFrame.Angles(0, 0, -0.06) end
		if J.LeftElbow then J.LeftElbow.Transform = CFrame.Angles(-0.12, 0, 0) end
		if J.RightElbow then J.RightElbow.Transform = CFrame.Angles(-0.12, 0, 0) end
	end
end)

]==========]
local TPL_TRAILER = [==========[
-- TrailerTow (шаблон): кладётся Builder в модель прицепа.
-- Прицеп буксируется тягачом из ObjectValue "TowedBy" в модели прицепа
-- (ставит сервер при прицеплении). Без тягача прицеп стоит на месте.
local model = script.Parent
local root = model:FindFirstChild("TrailerRoot") or model.PrimaryPart
if not root then return end

local spinJoints = {}
for _, d in ipairs(model:GetDescendants()) do
	if d:IsA("Motor6D") and d.Name:sub(1, 4) == "Spin" then table.insert(spinJoints, d) end
end

local function yawOf(cf) return math.atan2(-cf.LookVector.X, -cf.LookVector.Z) end
local heading = yawOf(root.CFrame)
local spinAngle = 0

game:GetService("RunService").Heartbeat:Connect(function(dt)
	local tow = model:FindFirstChild("TowedBy")
	local veh = tow and tow.Value
	if not veh or not veh.Parent then
		root.AssemblyLinearVelocity = Vector3.new(0, root.AssemblyLinearVelocity.Y, 0)
		root.AssemblyAngularVelocity = Vector3.zero
		return
	end
	local chassis = veh:FindFirstChild("Chassis") or veh.PrimaryPart
	if not chassis then return end

	-- точка сцепки на тягаче (атрибут ставит Builder)
	local hitchLocal = chassis:GetAttribute("TT_HitchLocal") or Vector3.new(0, 1.2, 10)
	local hitchPos = (chassis.CFrame * CFrame.new(hitchLocal)).Position

	-- курс прицепа с инерцией (при заднем ходе — плавнее, без «складывания»)
	local vehYaw = yawOf(chassis.CFrame)
	local diff = vehYaw - heading
	while diff > math.pi do diff = diff - math.pi * 2 end
	while diff < -math.pi do diff = diff + math.pi * 2 end
	local fwdSpeed = chassis.AssemblyLinearVelocity:Dot(Vector3.new(chassis.CFrame.LookVector.X, 0, chassis.CFrame.LookVector.Z))
	local reversing = fwdSpeed < -1
	local rate = reversing and 0.8 or 2.4
	heading = heading + math.clamp(diff, -rate * dt, rate * dt)
	if math.abs(diff) > 1.15 and not reversing then heading = vehYaw end

	-- центр прицепа должен быть позади сцепки на полдлины (+ дышло)
	local look = Vector3.new(-math.sin(heading), 0, -math.cos(heading)) -- направление «носа» прицепа
	local halfLen = root:GetAttribute("TT_HalfLen") or 10
	local target = hitchPos - look * (halfLen + 2.4)
	target = Vector3.new(target.X, root.Position.Y, target.Z)

	-- колёса крутятся от пройденного пути
	spinAngle = spinAngle + (math.abs(fwdSpeed) * dt) / 1.8 * (fwdSpeed >= 0 and 1 or -1)
	for _, j in ipairs(spinJoints) do j.Transform = CFrame.Angles(spinAngle, 0, 0) end

	-- мягкая тяга к точке сцепки + доводка курса угловой скоростью
	local pull = (target - root.Position) * 5
	root.AssemblyLinearVelocity = Vector3.new(pull.X, root.AssemblyLinearVelocity.Y, pull.Z)
	root.AssemblyAngularVelocity = Vector3.new(0, diff * 1.5, 0)
end)

]==========]

local function runBootstrap()
	local RS = game:GetService("ReplicatedStorage")
	local SSS = game:GetService("ServerScriptService")
	local function destroyNamed(parent, name) local o = parent:FindFirstChild(name) if o then o:Destroy() end end
	destroyNamed(RS, "TT_Shared"); destroyNamed(SSS, "TT_Modules"); destroyNamed(SSS, "TT_Templates"); destroyNamed(SSS, "TT_GameServer")
	local shared = Instance.new("Folder"); shared.Name = "TT_Shared"; shared.Parent = RS
	local cat = Instance.new("ModuleScript"); cat.Name = "Catalog"; cat.Source = CATALOG_SRC; cat.Parent = shared
	local mods = Instance.new("Folder"); mods.Name = "TT_Modules"; mods.Parent = SSS
	local bld = Instance.new("ModuleScript"); bld.Name = "Builder"; bld.Source = BUILDER_SRC; bld.Parent = mods
	local tpls = Instance.new("Folder"); tpls.Name = "TT_Templates"; tpls.Parent = SSS
	local function tpl(name, src) local s = Instance.new("Script"); s.Name = name; s.Source = src; s.Parent = tpls end
	tpl("VehicleDrive", TPL_VEHICLE); tpl("CitizenAnim", TPL_CITIZEN); tpl("TrailerTow", TPL_TRAILER)
	local gs = Instance.new("Script"); gs.Name = "TT_GameServer"; gs.Source = GAMESERVER_SRC; gs.Parent = SSS
	print("[TT] Установка завершена: карта, выставка 112 машин / 48 граждан / грузы / прицепы построены, сервер игры запущен (ServerScriptService > TT_GameServer).")
	print("[TT] Нажмите Play — играйте! Включите DataStore: Game Settings -> Security -> Enable Studio Access to API Services.")
end

runBootstrap()

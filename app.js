'use strict';

// BEGIN cars-data-core (generated)
// The release tool embeds this block in each site's existing JavaScript bundle.
const CarsCore = (() => {
  function groupEvidence(facts, keyOf, scopeOf) {
    const groups = new Map();
    const byScope = new Map();
    for (const fact of facts) {
      const key = keyOf(fact);
      const scope = scopeOf(fact);
      if (!byScope.has(scope)) byScope.set(scope, new Set());
      byScope.get(scope).add(key);
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(fact.source);
    }
    return { groups, byScope };
  }

  function hasConflict(byScope) {
    return Array.from(byScope.values()).some(values => values.size > 1);
  }

  function withinBounds(values, lower, upper) {
    const min = String(lower ?? '').trim();
    const max = String(upper ?? '').trim();
    return Boolean(values && values.length && values.every(value =>
      (!min || value >= Number(min)) && (!max || value <= Number(max))));
  }

  function sortRows(rows, levels, sourceCount, compare, sourceField) {
    const bySource = levels.find(level => level.field === sourceField);
    const counts = new Map();
    if (bySource || !levels.length) {
      for (const row of rows) counts.set(row, sourceCount(row));
    }
    return rows.slice().sort((left, right) => {
      if (bySource || !levels.length) {
        const delta = counts.get(left) - counts.get(right);
        if (delta) return bySource?.dir === 'asc' ? delta : -delta;
      }
      for (const level of levels) {
        if (level.field === sourceField) continue;
        const order = compare(left, right, level);
        if (order) return order;
      }
      return 0;
    });
  }

  const groupEnds = { '(': ')）', '（': ')）', '[': ']］', '［': ']］', '【': '】' };

  // Adapters can add boundaries using offsets in the decoded text. Never
  // delegate characters inside a group, even when separators are nested.
  function splitEnumList(report, extraBoundary) {
    const text = report.replace(/／/g, '/').replace(/＋/g, '+')
      .replace(/＆|&amp;/gi, '&').replace(/&nbsp;/gi, ' ');
    const parts = [];
    const closers = [];
    let start = 0;
    for (let index = 0; index < text.length; index++) {
      const ch = text[index];
      if (groupEnds[ch]) {
        closers.push(groupEnds[ch]);
        continue;
      }
      if (')）]］】'.includes(ch)) {
        if (closers.at(-1)?.includes(ch)) closers.pop();
        continue;
      }
      if (closers.length) continue;
      const boundary = /[、，;；\n]/.test(ch)
        || (ch === ',' && !(/\d/.test(text[index - 1]) && /\d/.test(text[index + 1])))
        || (ch === '/' && (/\s/.test(text[index - 1]) || /\s/.test(text[index + 1])))
        || (extraBoundary && extraBoundary(ch, text, start, index));
      if (boundary) {
        parts.push(text.slice(start, index).trim());
        start = index + 1;
      }
    }
    parts.push(text.slice(start).trim());
    return parts.filter(Boolean);
  }

  function enumMembers(reports, split, normalize) {
    const terms = new Set();
    for (const report of reports) {
      for (const part of split(report)) {
        const facets = normalize(part, report);
        for (const facet of Array.isArray(facets) ? facets : [facets]) {
          if (typeof facet === 'string' && facet.trim()) terms.add(facet);
        }
      }
    }
    return Array.from(terms);
  }

  // Pass normalized members directly or supply the same hooks as enumMembers.
  // Sort a fresh array for evidence comparison and encode member boundaries.
  function enumSetKey(reports, split = report => [report], normalize = part => part) {
    return JSON.stringify(enumMembers(reports, split, normalize).sort());
  }

  function matchesEnum(choices, members, previousReports = []) {
    // A saved compound selection keeps its original exact-match semantics.
    const matches = term => choices.includes(term);
    return members.some(matches) || previousReports.some(matches);
  }

  return { groupEvidence, hasConflict, withinBounds, sortRows, splitEnumList, enumMembers, enumSetKey, matchesEnum };
})();
// END cars-data-core

const $ = selector => document.querySelector(selector);
const aud = new Intl.NumberFormat('en-AU', {style: 'currency', currency: 'AUD', minimumFractionDigits: 0});
const fmt = number => number.toLocaleString('en-AU');
const norm = value => String(value).normalize('NFKC').trim().toLowerCase();
const uniq = values => [...new Set(values)];
const valid = value => value !== undefined && value !== null && value !== '';
const selected = new Set();
let lang = 'both';
let data, rows, fields, state, view = 'specs', activeTool = '', activeField = '', limit = 50;
const views = {};

function element(tag, text) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
}
function plain(en, zh) {
  return !zh || zh === en || lang === 'en' ? en : lang === 'zh' ? zh : en + ' · ' + zh;
}
function label(el, en, zh) {
  el.textContent = lang === 'zh' && zh ? zh : en;
  if (lang === 'both' && zh && zh !== en) {
    const sub = element('small', zh);
    sub.lang = 'zh-CN';
    el.append(sub);
  }
  return el;
}
const bi = (tag, en, zh) => label(element(tag), en, zh);
function button(en, zh, click, pressed) {
  const el = bi('button', en, zh);
  el.type = 'button';
  el.addEventListener('click', click);
  if (pressed !== undefined) el.setAttribute('aria-pressed', String(pressed));
  return el;
}
function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem('aucars.' + key)) ?? fallback; }
  catch { return fallback; }
}
function storeLocal(key, value) {
  try { localStorage.setItem('aucars.' + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

const brands = {
  'ALFA ROMEO':'阿尔法·罗密欧', 'ASTON MARTIN':'阿斯顿·马丁', AUDI:'奥迪', BENTLEY:'宾利',
  BMW:'宝马', BUICK:'别克', BYD:'比亚迪', CADILLAC:'凯迪拉克', CATERHAM:'卡特汉姆',
  CHERY:'奇瑞', CHEVROLET:'雪佛兰', CHRYSLER:'克莱斯勒', CITROEN:'雪铁龙', DAIHATSU:'大发',
  DEEPAL:'深蓝', DENZA:'腾势', DODGE:'道奇', FARIZON:'远程', FERRARI:'法拉利', FIAT:'菲亚特',
  FORD:'福特', GAC:'广汽', GEELY:'吉利', GENESIS:'捷尼赛思', GWM:'长城', HAVAL:'哈弗',
  HOLDEN:'霍顿', HONDA:'本田', HYUNDAI:'现代', 'INDEPENDENT CONSTRUCTOR':'独立制造商',
  INEOS:'英力士', ISUZU:'五十铃', JAGUAR:'捷豹', JEEP:'吉普', KIA:'起亚', LAMBORGHINI:'兰博基尼',
  'LAND ROVER':'路虎', LDV:'上汽大通', LEAPMOTOR:'零跑', LEXUS:'雷克萨斯', LOTUS:'路特斯',
  MAHINDRA:'马恒达', MASERATI:'玛莎拉蒂', MAZDA:'马自达', MCLAREN:'迈凯伦',
  'MERCEDES-BENZ':'奔驰', MG:'名爵', MITSUBISHI:'三菱', MORGAN:'摩根', NISSAN:'日产',
  ORA:'欧拉', PEUGEOT:'标致', POLESTAR:'极星', PORSCHE:'保时捷', RENAULT:'雷诺',
  'ROLLS-ROYCE':'劳斯莱斯', SAAB:'萨博', SKODA:'斯柯达', SSANGYONG:'双龙', SUBARU:'斯巴鲁',
  SUZUKI:'铃木', TANK:'坦克', TESLA:'特斯拉', TOYOTA:'丰田', VOLKSWAGEN:'大众', VOLVO:'沃尔沃',
  XPENG:'小鹏', ZEEKR:'极氪'
};
const meanings = {
  EREV:'增程', Other:'其他',
  'Kia Australia':'起亚澳大利亚', Standard:'标配', 'Not fitted':'未配备', Detailed:'详细参数', Summary:'基础参数',
  MHEV:'48V 轻混', Sedan:'三厢轿车', Hatchback:'两厢车', MacPherson:'麦弗逊', 'Multi-link':'多连杆',
  'Torsion beam':'扭力梁', '5MT':'5 速手动','4AT':'4 速自动','8AT':'8 速自动','6AT':'6 速自动',
  '8DCT':'8 速双离合','6DCT':'6 速双离合','7DCT':'7 速双离合', CVT:'无级变速',
  BEV:'纯电动', PHEV:'插电混动', HEV:'油电混动', 'BEV/FCEV':'纯电动或燃料电池',
  Diesel:'柴油', Petrol:'汽油', 'Other / Dual fuel':'其他或双燃料', Electric:'纯电动', Hybrid:'混动',
  'Small Car':'小型车', 'Medium Car':'中型车', 'Large Car':'大型车', 'Small SUV':'小型 SUV',
  'Medium SUV':'中型 SUV', 'Large SUV':'大型 SUV', 'People Mover':'多座 MPV', Van:'厢式车',
  'Sports Car':'跑车', 'Ute (4WD)':'四驱皮卡', AWD:'全轮驱动', RWD:'后驱', FWD:'前驱', '4WD':'四驱',
  Unrated:'未评级', Platinum:'白金', Gold:'金', Silver:'银', Bronze:'铜',
  'Remote key':'遥控钥匙', 'Bluetooth key':'蓝牙钥匙', 'UWB digital key':'UWB 数字钥匙',
  'NFC/RFID key':'NFC/RFID 钥匙', 'Smartwatch/wristband key':'智能手表/手环钥匙',
  'Australian Automobile Association · EV Index':'澳大利亚汽车协会 · 电动车指数',
  'BITRE · Road Vehicles Australia':'BITRE · 澳大利亚道路车辆登记数据'
};
const priceTypes = {
  msrp_excl_on_roads:['MSRP excl. on-road costs', '指导价，不含上路费用'],
  drive_away_estimate:['Drive-away estimate','预估落地价'], drive_away:['Drive-away','落地价']
};
function words(key, value) {
  const en = String(value);
  if (key === 'make') return [en, brands[en.toUpperCase()]];
  if (key === 'price_basis' && Object.hasOwn(priceTypes, en)) return priceTypes[en];
  if (key === 'charge') return [en, en.replace(/hrs?\s*/g,'小时').replace(/\s*mins?/g,'分钟')
    .replace('details unspecified','未注明条件').replace(/ charge\b/,' 电量')
    .replace(' range',' 续航').replace(/ charger\)$/, ' 充电桩)')];
  if (key === 'safety' || key === 'rating') return [en, en.replace(/(\d) star/,'$1 星')
    .replace(/Unrated|Platinum|Gold|Silver|Bronze/, s => meanings[s]).replace(/, (\d{4})$/, '，$1 年')];
  if (key === 'key_types') return [en, en.replace(/\b(Remote|Bluetooth|UWB digital|NFC\/RFID|Smartwatch\/wristband) key/g,
    s => meanings[s]).replaceAll('(optional)', '（选装）')];
  return [en, Object.hasOwn(meanings, en) ? meanings[en] : undefined];
}
function title(row) {
  return row.id.startsWith('aaa:') ? row.trim : [row.make, row.model, row.trim].join(' ');
}
function names(row) {
  const en = title(row) + (row.model_year ? ' (' + row.model_year + ')' : '');
  const make = brands[row.make.toUpperCase()];
  if (!make) return [en];
  const zh = en.toLowerCase().startsWith(row.make.toLowerCase())
    ? make + ' ' + en.slice(row.make.length).trim() : make + ' ' + en;
  return [en,lang === 'zh' ? zh : make + ' ' + row.model];
}

function keyMembers(value) {
  const reports = (value || '').split('|').map(item => item
    .replace(/NFC\s*[／/]\s*RFID/gi, 'NFC/RFID')
    .replace(/smartwatch\s*[／/]\s*wristband/gi, 'Smartwatch/wristband'));
  return CarsCore.enumMembers(reports, report => CarsCore.splitEnumList(report, (ch, text, start, index) =>
    (ch === '/' || ch === '+') && /\bkeys?$/i.test(text.slice(start, index).trim())
  ), part => {
    if (/^(?:[-—]+|n\/a|unknown|none)$/i.test(part)) return '';
    const optional = /^(?:○|optional\b)|\(optional\)$/i.test(part);
    const name = part.replace(/^(?:[●○]|optional\b|standard\b)\s*:?\s*/i, '')
      .replace(/\((?:optional|standard)\)$/i, '').trim();
    return name && optional ? name + ' (optional)' : name;
  });
}

function scopeOf(specs, field) {
  if (field === 'price_aud') return JSON.stringify([specs.price_basis, specs.price_location]);
  if (['range_km', 'fuel_l_100km', 'energy_kwh_100km'].includes(field)) {
    return (specs.test_cycle || '').toUpperCase();
  }
  return field;
}

// Field names, units and provenance are specific to the Australian catalogue.
// An empty field stays out of the picker until a feed actually reports it.
const groups = [
  ['Vehicle','车型'], ['Price','价格'], ['Performance','动力与能耗'],
  ['Charging','充电'], ['Safety & equipment','安全与配置'], ['Registration & sources','登记与来源'],
  ['Dimensions & capacity','车身与空间'], ['Chassis & tyres','底盘与轮胎'], ['Driver assistance','驾驶辅助'],
  ['Exterior & access','外观与进出'], ['Seats & climate','座椅与空调'], ['Cabin technology','座舱与多媒体']
];
const definitions = [
  ['make',0,'Make','品牌'], ['model',0,'Model','车系'], ['trim',0,'Variant','车型版本'],
  ['grade',0,'Grade','配置等级'],
  ['accel_s',2,'0–100 km/h (s)','百公里加速（秒）',1],
  ['top_kmh',2,'Top speed (km/h)','最高车速（公里/时）',1],
  ['drag_cd',6,'Drag coefficient (Cd)','风阻系数',1],
  ['turn_radius_m',7,'Turning radius (m)','转弯半径（米）',1],
  ['rear_steer',7,'Rear-wheel steering','后轮转向'],
  ['city_noa',8,'Urban navigation assist','NOA 城市领航'],
  ['app_control',9,'Remote app control','手机远程控制'],
  ['phone_key',9,'Bluetooth or UWB key','手机蓝牙或 UWB 钥匙'],
  ['mirror_memory',9,'Mirror memory','外后视镜记忆'],
  ['sentry',4,'Sentry mode','哨兵模式'],
  ['pressure_display',7,'Tyre pressure display','胎压显示'],
  ['flat_front',10,'Fold-flat front seats','前排座椅放平'],
  ['bev_heat_pump',10,'Heat pump on BEVs','纯电车型需热泵空调'],
  ['isofix',4,'ISOFIX anchors','ISOFIX 儿童座椅接口'],
  ['knee_airbag',4,'Driver knee airbag','驾驶员膝部气囊'],
  ['multi_brake',4,'Multi-collision braking','二次碰撞制动'],
  ['blind_detect',8,'Blind spot detection','盲区监测'],
  ['side_sensors',8,'Side parking sensors','侧向驻车雷达'],
  ['cabin_camera',8,'Cabin safety camera','车内安全摄像头'],
  ['sunroof',9,'Sunroof','天窗'],
  ['heated_mirror',9,'Heated mirrors','后视镜加热'],
  ['remote_start',9,'Remote engine start','远程启动发动机'],
  ['passenger_electric',10,'Power passenger seat','副驾电动调节'],
  ['rear_climate',10,'Rear climate control','后排独立空调'],
  ['sun_blinds',10,'Rear sunshades','后排遮阳帘'],
  ['coverage',0,'Specification coverage','参数完整度'],
  ['count',0,'Reported fields','已收录参数数',1],
  ['length_mm',6,'Length (mm)','车长（毫米）',1],
  ['width_mm',6,'Width (mm)','车宽（毫米）',1],
  ['height_mm',6,'Height (mm)','车高（毫米）',1],
  ['wheelbase_mm',6,'Wheelbase (mm)','轴距（毫米）',1],
  ['clearance_mm',6,'Clearance (mm)','最小离地间隙（毫米）',1],
  ['boot_l',6,'Boot, all seats up (L)','常规行李厢（升）',1],
  ['boot_folded_l',6,'Boot, rear seats down (L)','后排放倒容积（升）',1],
  ['boot_five_l',6,'Boot, five seats up (L)','五座状态行李厢（升）',1],
  ['tare_kg',6,'Tare (kg)','空车质量（千克）',1],
  ['kerb_kg',6,'Kerb weight (kg)','整备质量（千克）',1],
  ['max_kerb_kg',6,'Max kerb weight (kg)','最大整备质量（千克）',1],
  ['gvm_kg',6,'Gross vehicle mass (kg)','最大允许总质量（千克）',1],
  ['braked_kg',6,'Braked towing (kg)','带制动拖挂（千克）',1],
  ['unbraked_kg',6,'Unbraked towing (kg)','无制动拖挂（千克）',1],
  ['displacement_cc',2,'Displacement (cc)','发动机排量（毫升）',1],
  ['cylinders',2,'Cylinders','气缸数',1],
  ['bore_mm',2,'Bore (mm)','缸径（毫米）',1],
  ['stroke_mm',2,'Stroke (mm)','活塞行程（毫米）',1],
  ['compression',2,'Compression ratio','压缩比',1],
  ['engine_kw',2,'Engine power (kW)','发动机功率（千瓦）',1],
  ['torque_nm',2,'Engine torque (Nm)','发动机扭矩（牛米）',1],
  ['motor_kw',2,'Motor power (kW)','主电机功率（千瓦）',1],
  ['motor_nm',2,'Motor torque (Nm)','主电机扭矩（牛米）',1],
  ['rear_motor_kw',2,'Rear motor (kW)','后电机功率（千瓦）',1],
  ['rear_motor_nm',2,'Rear motor (Nm)','后电机扭矩（牛米）',1],
  ['system_kw',2,'System power (kW)','系统综合功率（千瓦）',1],
  ['system_nm',2,'System torque (Nm)','系统综合扭矩（牛米）',1],
  ['battery_v',2,'Battery (V)','电池电压（伏）',1],
  ['tank_l',2,'Fuel tank (L)','油箱容积（升）',1],
  ['urban_l',2,'Urban (L/100 km)','市区百公里油耗（升）',1],
  ['extra_l',2,'Extra-urban (L/100 km)','市郊百公里油耗（升）',1],
  ['co2',2,'CO₂ (g/km)','每公里二氧化碳（克）',1],
  ['front_axle',7,'Front suspension','前悬架'],
  ['rear_axle',7,'Rear suspension','后悬架'],
  ['front_disc',7,'Front discs (mm)','前制动盘直径（毫米）',1],
  ['rear_disc',7,'Rear discs (mm)','后制动盘直径（毫米）',1],
  ['tyre_mm',7,'Tyre width (mm)','轮胎宽度（毫米）',1],
  ['profile_pct',7,'Tyre profile (%)','轮胎扁平比（%）',1],
  ['wheel_in',7,'Wheel size (in)','轮毂尺寸（英寸）',1],
  ['tpms',7,'Tyre pressure monitor','胎压监测'],
  ['auto_hold',7,'Auto hold with EPB','电子驻车及自动驻车'],
  ['abs',4,'ABS','防抱死制动'],
  ['esc',4,'Stability control','车身稳定控制'],
  ['child_lock',4,'Child locks','儿童锁'],
  ['front_airbags',4,'Front airbags','前排正面气囊'],
  ['side_airbags',4,'Front side airbags','前排侧气囊'],
  ['curtain',4,'Curtain airbags','侧气帘'],
  ['centre_airbag',4,'Centre airbag','前排中央气囊'],
  ['aeb',8,'Emergency braking','主动刹车'],
  ['lane_keep',8,'Lane keeping','车道保持辅助'],
  ['lane_follow',8,'Lane following','车道跟随辅助'],
  ['blind_assist',8,'Blind spot collision assist','盲区防碰撞辅助'],
  ['blind_camera',8,'Blind spot camera','盲区影像'],
  ['rear_cross',8,'Rear cross traffic assist','后方横向来车辅助'],
  ['reverse_brake',8,'Reverse braking assist','倒车防碰撞辅助'],
  ['around_camera',8,'Surround view','360° 全景影像'],
  ['rear_camera',8,'Reversing camera','倒车影像'],
  ['parking_sensors',8,'Parking sensors','驻车雷达'],
  ['speed_assist',8,'Speed limit assist','限速辅助'],
  ['adaptive_cruise',8,'Adaptive cruise control','自适应巡航'],
  ['fatigue_alert',8,'Driver attention alert','疲劳驾驶提醒'],
  ['exit_warning',8,'Safe exit assist','开门安全辅助'],
  ['remote_park',8,'Remote parking','遥控泊车'],
  ['high_beam',9,'Auto high beam','自动远光灯'],
  ['auto_lights',9,'Automatic headlights','自动大灯'],
  ['rain_sensor',9,'Rain-sensing wipers','感应雨刷'],
  ['smart_key',9,'Smart key & push start','智能钥匙及一键启动'],
  ['remote_lock',9,'Remote locking','遥控门锁'],
  ['roof_glass',9,'Panoramic sunroof','全景天窗'],
  ['powered_boot',9,'Powered tailgate','电动尾门'],
  ['sliding_doors',9,'Powered sliding doors','电动侧滑门'],
  ['day_lights',9,'LED running lights','LED 日间行车灯'],
  ['fog_led',9,'LED front fog lamps','LED 前雾灯'],
  ['privacy_glass',9,'Privacy glass','隐私玻璃'],
  ['driver_electric',10,'Power driver seat','主驾电动调节'],
  ['driver_memory',10,'Seat memory','座椅记忆'],
  ['heated_front',10,'Heated front seats','前排座椅加热'],
  ['heated_rear',10,'Heated rear seats','后排座椅加热'],
  ['cooled_front',10,'Ventilated front seats','前排座椅通风'],
  ['heated_wheel',10,'Heated steering wheel','方向盘加热'],
  ['dual_climate',10,'Dual-zone climate control','双区自动空调'],
  ['rear_vents',10,'Rear air vents','后排出风口'],
  ['hud',11,'Head-up display','抬头显示'],
  ['wireless_charging',11,'Wireless phone charging','手机无线充电'],
  ['carplay',11,'Wireless CarPlay','无线苹果 CarPlay'],
  ['android',11,'Wireless Android Auto','无线安卓 Auto'],
  ['dab',11,'Digital radio','数字广播'],
  ['navigation',11,'Built-in navigation','车载导航'],
  ['speakers',11,'Speakers','扬声器数量',1],
  ['body',0,'Body','车身类型'], ['model_year',0,'Model year','年款',1], ['seats',0,'Seats','座位数',1],
  ['msrp',1,'MSRP (AUD)','指导价（澳元）',1], ['drive',1,'Drive-away (AUD)','落地价含预估（澳元）',1],
  ['price_basis',1,'Price basis','价格口径'], ['price_location',1,'Price location','报价地区'],
  ['powertrain',2,'Powertrain','动力类型'], ['drivetrain',2,'Drive','驱动形式'],
  ['transmission',2,'Transmission','变速箱'], ['power_kw',2,'Power (kW)','功率（千瓦）',1],
  ['range_km',2,'EV range (km)','纯电续航（公里）',1], ['test_cycle',2,'Test cycle','测试工况'],
  ['energy_kwh_100km',2,'Energy (kWh/100 km)','百公里电耗（度）',1],
  ['fuel_l_100km',2,'Fuel (L/100 km)','百公里油耗（升）',1],
  ['battery_kwh',2,'Battery (kWh)','电池容量（度）',1],
  ['minutes',3,'Charge time (min)','充电时长（分钟）',1], ['window',3,'Charge window','充电区间'],
  ['from_pct',3,'Start (%)','起始电量（%）',1], ['to_pct',3,'End (%)','结束电量（%）',1],
  ['charger_kw',3,'Charger (kW)','充电桩功率（千瓦）',1], ['charger_v',3,'Charger (V)','充电桩电压（伏）',1],
  ['added_km',3,'Range added (km)','补充续航（公里）',1], ['charge',3,'Charging conditions','充电条件原文'],
  ['rating',4,'ANCAP rating','ANCAP 安全评级'], ['stars',4,'ANCAP stars','ANCAP 星级',1],
  ['rating_year',4,'Rating year','评级年份',1], ['van_score',4,'Van score (%)','厢式车得分（%）',1],
  ['safety',4,'ANCAP report','ANCAP 原始评级'], ['key_types',4,'Key types','钥匙类型'],
  ['registrations',5,'Registered by model & fuel','同车系同动力登记量',1],
  ['built',5,'Year built','制造年份'], ['fuels',5,'Fuel','动力类型'], ['total',5,'Registered vehicles','登记车辆数',1],
  ['source',5,'Data source','数据来源'], ['sources',5,'Source count','参数来源数',1]
].map(([key,group,en,zh,number]) => ({key,group,en,zh,number:!!number}));
const byKey = Object.fromEntries(definitions.map(f => [f.key, f]));
// Keep the Chinese catalogue's condition IDs, section order and enabled
// defaults. Prices here are whole Australian dollars, never drive-away estimates.
const coreSections = [
  ['performance','Performance & range','性能/续航'],
  ['smart','Key equipment','核心配置'],
  ['comfort','Comfort & convenience','舒适/便利']
];
const coreRules = [
  ['energy_type','powertrain',0,'choice',['BEV']],
  ['vehicle_length','length_mm',0,'range',['','5000'],false],
  ['vehicle_height','height_mm',0,'range',['','1500']],
  ['curb_weight','kerb_kg',0,'range',['','2200']],
  ['msrp','msrp',0,'range',['','70000']],
  ['zero_to_hundred','accel_s',0,'range',['0','7']],
  ['ev_range','range_km',0,'range',['150','']],
  ['top_speed','top_kmh',0,'range',['180','']],
  ['drag_coefficient','drag_cd',0,'range',['','0.25']],
  ['drive_mode','drivetrain',1,'choice',[],false],
  ['rear_wheel_steering','rear_steer',1,'feature',null,false],
  ['turning_radius','turn_radius_m',1,'range',['','5.5']],
  ['city_navigation','city_noa',1],
  ['remote_start','remote_start',1],
  ['remote_control','app_control',1],
  ['bluetooth_key','phone_key',1],
  ['seat_memory','driver_memory',1],
  ['mirror_memory','mirror_memory',1],
  ['sentry_mode','sentry',1],
  ['tire_pressure_display','pressure_display',1],
  ['front_seat_flat','flat_front',2,'feature',null,false],
  ['rain_sensor_wiper','rain_sensor',2],
  ['auto_headlight','auto_lights',2],
  ['bev_heat_pump','bev_heat_pump',2]
].map(([id,key,section,kind='feature',values,enabled=true]) => ({id,key,section,kind,values,enabled}));
const coreByKey = new Map(coreRules.map(c => [c.key,c]));

function coreRule(c) {
  if (c.kind === 'range') return {op:'range',min:c.values[0],max:c.values[1],core:true};
  return {op:'any',values:c.kind === 'choice' ? [...c.values] : ['Standard'],core:true};
}
function initialConditions() {
  return Object.fromEntries(coreRules.filter(c => c.enabled).map(c => [c.key,coreRule(c)]));
}
function applicable(item, key) {
  const power = item.values.powertrain;
  if (!power.length) return true;
  if (key === 'bev_heat_pump') return power.includes('BEV');
  if (key === 'range_km') return power.some(v => ['BEV','PHEV','EREV'].includes(v));
  return true;
}
function assess(item, rules) {
  const pending = [];
  for (const [key,rule] of rules) {
    if (rule.core && coreByKey.has(key)) {
      if (!applicable(item,key)) continue;
      const values = item.values[key];
      if (!values.length) {
        pending.push(key);
        continue;
      }
      // Mixed reports must not hide explicit negative evidence.
      if (rule.op === 'any' && !values.every(v => rule.values.includes(v))) return null;
    }
    if (!filterField(item,key,rule)) return null;
  }
  return pending;
}
const options = {
  any:['Any selected','任选其一'], range:['Range','范围'], contains:['Contains','包含'],
  excludes:['Does not contain','不包含'], equals:['Equals','等于'], present:['Has value','有有效值'],
  missing:['Unknown','缺失值']
};
function entries(row, key, catalogue) {
  if (key === 'make' || key === 'model') return [row[key]];
  if (row.fuels) {
    if (key === 'built') return Object.keys(row.years || {});
    if (key === 'fuels') return Object.keys(row.fuels);
    if (key === 'total') return [row.total];
    return [];
  }
  if (key === 'count') return [fieldCount(row)];
  if (key === 'coverage') return [fieldCount(row) >= 45 ? 'Detailed' : 'Summary'];
  if (key === 'registrations') return [row.registrations?.count].filter(valid);
  if (key === 'trim' || key === 'model_year') return [row[key]].filter(valid);
  if (key === 'sources') return [uniq(row.observations.map(o => o.source)).length];
  return uniq(row.observations.flatMap(({source, specs:s}) => {
    if (key === 'source') return catalogue.sources[source].name;
    if (key === 'msrp') return s.price_basis === 'msrp_excl_on_roads' ? s.price_aud : [];
    if (key === 'drive') return ['drive_away','drive_away_estimate'].includes(s.price_basis) ? s.price_aud : [];
    if (key === 'key_types') return keyMembers(s.key_types);
    if (key === 'phone_key' && s.phone_key === undefined) {
      return keyMembers(s.key_types).some(v => /^(Bluetooth|UWB digital) key$/i.test(v)) ? 'Standard' : [];
    }
    return s[key];
  }).filter(valid));
}
function fieldCount(row) {
  return uniq(row.observations.flatMap(o => Object.keys(o.specs).filter(k => valid(o.specs[k])))).length;
}
function indexRow(row, catalogue) {
  const values = {}, search = [];
  for (const f of definitions) {
    const items = entries(row, f.key, catalogue);
    values[f.key] = items;
    for (const item of items) search.push(...words(f.key,item));
  }
  return {row, values, search:norm(search.join(' '))};
}
function filterField(item, key, rule) {
  const values = item.values[key];
  if (rule.op === 'present') return values.length > 0;
  if (rule.op === 'missing') return !values.length;
  if (rule.op === 'range') return CarsCore.withinBounds(values, rule.min, rule.max);
  if (rule.op === 'any') {
    const raw = key === 'key_types' ? item.row.observations.map(o => o.specs.key_types) : [];
    return CarsCore.matchesEnum(rule.values, values, raw);
  }
  const terms = values.flatMap(v => words(key,v)).filter(valid).map(norm);
  const term = norm(rule.value);
  if (rule.op === 'equals') return terms.includes(term);
  const found = terms.some(s => s.includes(term));
  return rule.op === 'excludes' ? !!terms.length && !found : found;
}
// Counts must use only the intersection of the selected years and fuels.
function subsetFleet(item, filters) {
  if (!item.row.fuels || !(filters.built || filters.fuels)) return item;
  const accept = (key, value) => !filters[key] || filterField({values:{[key]:[value]}}, key, filters[key]);
  const fuels = {}, years = [];
  for (const [year, counts] of Object.entries(item.row.years || {'':item.row.fuels})) {
    if (!accept('built',year)) continue;
    for (const [fuel,n] of Object.entries(counts)) {
      if (!accept('fuels',fuel)) continue;
      fuels[fuel] = (fuels[fuel] || 0) + n;
      years.push(year);
    }
  }
  const total = Object.values(fuels).reduce((a,b) => a+b,0);
  if (!total) return null;
  return {...item, row:{...item.row,fuels,total},values:{...item.values,fuels:Object.keys(fuels),built:uniq(years),total:[total]}};
}
function findRows(source, config) {
  const terms = norm(config.q).split(/\s+/);
  const rules = Object.entries(config.filters);
  const filtered = [];
  for (const original of source) {
    const item = subsetFleet(original,config.filters);
    if (!item || !terms.every(term => item.search.includes(term))) continue;
    const pending = assess(item,rules);
    if (pending) filtered.push({...item,pending});
  }
  return CarsCore.sortRows(filtered,config.order,item => item.values.sources[0] || 0,(a,b,level) => {
    const x = a.values[level.field][0], y = b.values[level.field][0];
    if (!valid(x) || !valid(y)) return Number(!valid(x))-Number(!valid(y));
    const custom = level.priority;
    if (custom?.length) {
      const rank = v => {
        const i = custom.findIndex(t => words(level.field,v).filter(valid).map(norm).includes(t));
        return i < 0 ? Infinity : i;
      };
      const diff = rank(x)-rank(y);
      if (diff) return diff;
    }
    const delta = typeof x === 'number' ? x-y : x.localeCompare(y,'en-AU',{numeric:true});
    return level.dir === 'asc' ? delta : -delta;
  },'sources');
}
function defaults(fleet) {
  return {q:'',filters:fleet ? {} : initialConditions(), order:fleet ? [{field:'total',dir:'desc'}] : [{field:'count',dir:'desc'},{field:'make',dir:'asc'}],
    columns:fleet ? ['make','model','fuels','total'] : ['trim','powertrain','seats','fuel_l_100km','range_km','price_aud']};
}
function initView(fleet) {
  const indexed = (fleet ? data.fleet : data.variants).map(row => indexRow(row,data));
  const visible = definitions.filter(f => indexed.some(item => item.values[f.key].length));
  const choices = {};
  for (const f of visible) {
    const all = indexed.flatMap(item => item.values[f.key]);
    choices[f.key] = uniq(all).sort((a,b) => f.number ? a-b : String(a).localeCompare(String(b),'en-AU',{numeric:true}));
  }
  const initial = defaults(fleet);
  if (!fleet && !visible.includes(byKey.msrp)) initial.order = [{field:'make',dir:'asc'}];
  return {indexed, visible, initial, choices, config:structuredClone(initial)};
}
function resetView() {
  const v = views[view];
  state = v.config = structuredClone(v.initial);
  limit = 50;
  redraw();
}
function update(key, rule) {
  if (rule) state.filters[key] = rule;
  else delete state.filters[key];
  limit = 50;
  render();
}
function bindRange(box, f, core=false) {
  const rule = state.filters[f.key];
  const wrap = element('div');
  wrap.className = 'bounds';
  const inputs = ['min','max'].map((side,i) => {
    const el = element('input');
    el.type = 'number';
    el.step = 'any';
    el.min = '0';
    el.inputMode = 'decimal';
    el.placeholder = i ? plain('Max','最高') : plain('Min','最低');
    el.setAttribute('aria-label', plain(f.en + (i?' maximum':' minimum'), f.zh + (i?'上限':'下限')));
    el.value = rule?.op === 'range' ? rule[side] : '';
    if (core && f.key === 'accel_s') el.max = '10';
    el.dataset.bound = f.key + '-' + side;
    el.oninput = () => {
      if (el.max && Number(el.value) > Number(el.max)) el.value = el.max;
      for (const other of document.querySelectorAll('[data-bound="'+el.dataset.bound+'"]')) other.value = el.value;
      const [min,max] = inputs.map(input => input.value);
      update(f.key, min || max ? {op:'range',min,max,core} : null);
    };
    return el;
  });
  wrap.append(inputs[0], element('span','–'),inputs[1]);
  box.append(wrap);
}
function isChosen(key, v) { return state.filters[key]?.values?.includes(v) || false; }
function choice(f,v,core=false) {
  const el = button(...words(f.key,v),() => {
    const items = new Set(state.filters[f.key]?.values || []);
    if (items.has(v)) items.delete(v); else items.add(v);
    update(f.key,items.size ? {op:'any',values:[...items],core} : null);
  },isChosen(f.key,v));
  el.className = 'choice';
  el.dataset.choice = f.key;
  el.choiceValue = v;
  return el;
}
function quick() {
  $('#ranges').replaceChildren();
  $('#common').replaceChildren();
  for (const key of view === 'specs' ? ['msrp','range_km'] : ['total']) {
    const f = byKey[key];
    if (!fields.includes(f)) continue;
    const block = element('div');
    block.append(bi('span',f.en,f.zh));
    bindRange(block,f,view === 'specs');
    $('#ranges').append(block);
  }
  for (const key of view === 'specs' ? ['powertrain','coverage','body'] : ['fuels','built']) {
    const f = byKey[key];
    if (!fields.includes(f)) continue;
    const line = element('div');
    line.className = 'quickline';
    const values = key === 'powertrain' ? uniq(['BEV','EREV','PHEV','HEV','MHEV','Petrol','Diesel','Other',...f.choices]) : f.choices;
    line.append(bi('strong',f.en,f.zh),...values.map(v => choice(f,v,key === 'powertrain')));
    $('#common').append(line);
  }
}

function buildCorePanel() {
  const panel = $('#core-panel');
  panel.hidden = view !== 'specs';
  if (panel.hidden) return;
  label($('#clear-filters'),'Clear filters','清空筛选条件');
  label($('#core-note'),'Unknown core specs stay in the results. Open a model to see what needs checking.',
    '核心条件缺失时保留车型，点击车型名可查看待核实项。');
  const body = $('#core-groups');
  body.replaceChildren();
  for (const [i,[id,en,zh]] of coreSections.entries()) {
    const group = element('section');
    group.className = 'condition-group';
    const heading = bi('h3',en,zh);
    heading.id = 'core-' + id;
    group.setAttribute('aria-labelledby',heading.id);
    group.append(heading);
    for (const c of coreRules.filter(c => c.section === i)) {
      const f = byKey[c.key];
      const block = element('div');
      block.className = 'core-rule';
      if (c.kind === 'choice') {
        block.append(bi('strong',f.en,f.zh));
        const choices = c.key === 'powertrain'
          ? uniq(['BEV','EREV','PHEV','HEV','MHEV','Petrol','Diesel','Other',...(f.choices || [])])
          : uniq(['AWD','FWD','RWD',...(f.choices || [])]);
        const buttons = element('div');
        buttons.className = 'core-choices';
        for (const v of choices) buttons.append(choice(f,v,true));
        block.append(buttons);
      } else {
        const toggle = element('input');
        toggle.type = 'checkbox';
        toggle.dataset.condition = c.key;
        toggle.onchange = () => update(c.key,toggle.checked ? coreRule(c) : null);
        const caption = element('label');
        caption.append(toggle,bi('span',f.en,f.zh));
        block.append(caption);
        if (c.kind === 'range') bindRange(block,f,true);
        if (!fields.includes(f)) block.append(bi('span','No reports','暂无数据'));
      }
      group.append(block);
    }
    body.append(group);
  }
}
function updateCorePanel() {
  if (view !== 'specs') return;
  const active = coreRules.filter(c => state.filters[c.key]?.core);
  label($('#core-title'),'Core filters · '+active.length+' / '+coreRules.length,
    '核心条件 · 已启用 '+active.length+' 项');
  for (const el of document.querySelectorAll('[data-condition]')) {
    el.checked = !!state.filters[el.dataset.condition]?.core;
  }
}
function clearFilters() {
  state.q = '';
  state.filters = {};
  limit = 50;
  redraw();
}


function menu(items, value, title, change) {
  const el = element('select');
  el.setAttribute('aria-label',plain(...title));
  for (const [id,en,zh] of items) el.append(new Option(plain(en,zh),id));
  el.value = value;
  el.onchange = () => change(el.value);
  return el;
}
function filterEditor(box, f) {
  box.replaceChildren();
  const key = f.key;
  const first = f.number ? 'range' : 'any';
  const ops = [first,...(f.number ? [] : ['contains','excludes','equals']),'present','missing'];
  const rule = state.filters[key];
  const top = element('div');
  top.className = 'row';
  const body = element('div');
  function editor(op) {
    body.replaceChildren();
    if (op === 'range') {
      bindRange(body,f);
      body.append(bi('p','Observed range ' + f.choices[0] + ' – ' + f.choices.at(-1) + ' · inclusive',
        '已知范围 ' + f.choices[0] + ' – ' + f.choices.at(-1) + '，包含上下限'));
    } else if (op === 'any') {
      const choices = element('div');
      choices.className = 'choices';
      const list = f.choices.map(v => choice(f,v));
      if (list.length > 8) {
        const input = element('input');
        input.type = 'search';
        input.placeholder = plain('Find an option','查找选项');
        input.setAttribute('aria-label', input.placeholder);
        input.oninput = () => list.forEach((el,i) => {
          el.hidden = !norm(words(key,f.choices[i]).join(' ')).includes(norm(input.value));
        });
        body.append(input);
      }
      choices.append(...list);
      body.append(choices);
    } else if (op === 'present' || op === 'missing') {
      body.append(bi('p',...(op === 'present'
        ? ['Only records with a reported value.','仅显示有明确记录的车辆。']
        : ['Only records with no reported value.','仅显示缺少该参数的车辆。'])));
    } else {
      const input = element('input');
      input.type = 'search';
      input.placeholder = plain('Enter text','输入文字');
      input.setAttribute('aria-label',input.placeholder);
      input.value = state.filters[key]?.value || '';
      const apply = () => update(key, input.value.trim() ? {op,value:input.value.trim()} : null);
      input.onkeydown = e => { if (e.key === 'Enter') apply(); };
      body.append(input,button('Apply','应用',apply));
    }
  }
  const opSelect = menu(ops.map(op => [op,...options[op]]),rule?.op || first,['Match','筛选方式'],op => {
    update(key,['present','missing'].includes(op) ? {op} : null);
    editor(op);
  });
  top.append(bi('h3',f.en,f.zh),opSelect,button('Clear field','清除此项',() => {
    update(key,null);
    filterEditor(box,f);
  }));
  box.append(top,body);
  editor(opSelect.value);
}
function advanced(drawer) {
  const area = element('div'), side = element('div'), editor = element('div');
  area.className = 'advanced';
  side.className = 'rail';
  editor.className = 'editor';
  if (!fields.includes(byKey[activeField])) activeField = fields[0].key;
  const find = element('input');
  find.type = 'search';
  find.placeholder = plain('Find a field','查找参数');
  find.setAttribute('aria-label',find.placeholder);
  const list = element('div');
  function drawList() {
    list.replaceChildren();
    groups.forEach((group,index) => {
      const choices = fields.filter(f => f.group === index && norm([f.en,f.zh,...group].join(' ')).includes(norm(find.value)));
      if (!choices.length) return;
      list.append(bi('strong',...group));
      for (const f of choices) {
        const el = button(f.en,f.zh,() => {
          activeField = f.key;
          for (const node of list.querySelectorAll('button')) node.setAttribute('aria-pressed',String(el === node));
          filterEditor(editor,f);
        },activeField === f.key);
        el.dataset.field = f.key;
        el.classList.toggle('used',!!state.filters[f.key]);
        list.append(el);
      }
    });
  }
  find.oninput = drawList;
  drawList();
  side.append(find,list);
  filterEditor(editor,byKey[activeField]);
  area.append(side,editor);
  drawer.append(bi('p','Match any option in a field and every active field. Missing values have their own filter.',
    '同一字段多选满足任一项即可，不同字段需同时满足。可单独筛选缺失值。'),area);
}
function sortEditor(drawer) {
  const free = fields.filter(f => !state.order.some(l => l.field === f.key));
  state.order.forEach((level,i) => {
    const line = element('div');
    line.className = 'row';
    const priority = element('input');
    priority.type = 'text';
    priority.value = (level.priority || []).join(', ');
    priority.placeholder = plain('Priority, comma separated','按优先顺序输入，用逗号分隔');
    priority.setAttribute('aria-label',priority.placeholder);
    priority.hidden = byKey[level.field].number;
    priority.oninput = () => {
      level.priority = priority.value.split(/[,，]/).map(norm).filter(Boolean);
      render();
    };
    line.append(element('b',String(i+1)),
      menu(fields.filter(f => free.includes(f) || f.key === level.field).map(f => [f.key,f.en,f.zh]),level.field,
        ['Sort field','排序字段'], key => {level.field = key; level.priority = []; redraw();}),
      menu([['asc','Ascending','升序'],['desc','Descending','降序']],level.dir,['Direction','方向'], dir => {
        level.dir = dir;
        render();
      }),priority,button('Remove','移除',() => {state.order.splice(i,1);redraw();}));
    drawer.append(line);
  });
  if (free.length) drawer.append(button('Add sort level','增加排序级别',() => {
    state.order.push({field:free[0].key,dir:'asc'});
    redraw();
  }));
  drawer.append(button('Restore order','恢复默认排序',() => {
    state.order = structuredClone(views[view].initial.order);
    redraw();
  }));
}
const price = {key:'price_aud',en:'Price (AUD)',zh:'价格（澳元）'};
function columnEditor(drawer) {
  const list = element('div');
  list.className = 'choices';
  const choices = view === 'specs' ? [price,...fields] : fields;
  for (const f of choices) {
    const el = button(f.en,f.zh,() => {
      const i = state.columns.indexOf(f.key);
      if (i < 0) state.columns.push(f.key);
      else state.columns.splice(i,1);
      el.setAttribute('aria-pressed',String(i < 0));
      render();
    },state.columns.includes(f.key));
    el.disabled = (view === 'specs' ? ['trim'] : ['make','model']).includes(f.key);
    list.append(el);
  }
  drawer.append(list,button('Restore columns','恢复默认列',() => {
    state.columns = [...views[view].initial.columns];
    redraw();
  }));
}
function historyEditor(drawer) {
  const key = 'saved.' + view;
  const history = readLocal(key,[]);
  const input = element('input');
  input.placeholder = plain('Name this search','给筛选命名');
  input.setAttribute('aria-label',input.placeholder);
  function persist() {
    if (storeLocal(key,history)) redraw();
    else drawer.append(bi('p','Storage unavailable','浏览器存储不可用'));
  }
  drawer.append(bi('p','Saved on this browser and domain.','仅保存在当前浏览器和域名下。'),input,
    button('Save filters','保存筛选',() => {
      history.unshift({name:input.value.trim() || new Date().toLocaleString(),config:structuredClone(state)});
      persist();
    }));
  history.forEach((saved,i) => {
    const line = element('div');
    line.className = 'row';
    const apply = button('Restore','恢复',() => {
      const config = structuredClone(saved.config);
      if (Object.keys(config.filters).some(k => !byKey[k])) return;
      config.order = config.order.filter(level => fields.includes(byKey[level.field]));
      state = views[view].config = config;
      limit = 50;
      activeTool = '';
      redraw();
    });
    line.append(element('b',saved.name),apply,button('Delete','删除',() => {
      history.splice(i,1);
      persist();
    }));
    drawer.append(line);
  });
}
function tools() {
  const box = $('#tools'), drawer = $('#drawer');
  box.replaceChildren();
  drawer.replaceChildren();
  drawer.hidden = !activeTool;
  for (const [id,en,zh,build] of [
    ['filter','All filters (' + fields.length + ')','全部筛选',advanced],
    ['sort','Sort','多级排序',sortEditor],['columns','Columns','显示列',columnEditor],
    ['history','Saved searches','筛选历史',historyEditor]
  ]) {
    const open = activeTool === id;
    const el = button(en,zh,() => { activeTool = open ? '' : id; tools(); });
    el.setAttribute('aria-controls','drawer');
    el.setAttribute('aria-expanded',String(open));
    box.append(el);
    if (open) build(drawer);
  }
}
function drawTags() {
  updateCorePanel();
  const tags = $('#tags');
  tags.replaceChildren();
  for (const el of document.querySelectorAll('[data-choice]')) {
    el.setAttribute('aria-pressed',String(isChosen(el.dataset.choice,el.choiceValue)));
  }
  for (const el of document.querySelectorAll('[data-field]')) el.classList.toggle('used',!!state.filters[el.dataset.field]);
  for (const [key,rule] of Object.entries(state.filters)) {
    if (rule.core) continue;
    const f = byKey[key];
    function text(i) {
      if (rule.op === 'any') return rule.values.map(v => {
        const pair = words(key,v);
        return pair[i] || pair[0];
      }).join(' / ');
      if (rule.op === 'range') return (rule.min || '…') + ' – ' + (rule.max || '…');
      return options[rule.op][i] + (rule.value ? ' ' + rule.value : '');
    }
    tags.append(button(f.en + ' · ' + text(0) + ' ×',f.zh + ' · ' + text(1) + ' ×',() => {
      delete state.filters[key];
      limit = 50;
      redraw();
    }));
  }
  for (const el of document.querySelectorAll('[data-bound]')) {
    const [key,side] = el.dataset.bound.split('-');
    if (document.activeElement !== el) el.value = state.filters[key]?.[side] || '';
  }
}

function linkFor(name,url) {
  const node = bi('a',...words('source',name));
  node.href = url;
  return node;
}
function report(specs, key) {
  const value = specs[key];
  if (key === 'price_aud') {
    const [en,zh] = words('price_basis',specs.price_basis);
    const location = specs.price_location ? ', ' + specs.price_location : '';
    return [aud.format(value)+' ('+en+location+')', aud.format(value)+'（'+zh+location+'）'];
  }
  if (['range_km','fuel_l_100km','energy_kwh_100km'].includes(key) && specs.test_cycle) {
    return [value + ' (' + specs.test_cycle + ')'];
  }
  return words(key,value);
}
function evidence(catalogue, obs) {
  const source = catalogue.sources[obs.source];
  if (obs.source === 'kia' && /^[a-z0-9-]+$/.test(obs.series || '')) {
    return {name:source.name, url:'https://www.kia.com/au/cars/' + obs.series + '/features.html'};
  }
  return source;
}
function specCell(catalogue, variant, field) {
  const cell = element('td'), list = element('ul');
  const facts = variant.observations.filter(obs => valid(obs.specs[field]));
  const {byScope} = CarsCore.groupEvidence(facts,obs => field === 'key_types'
    ? CarsCore.enumSetKey(keyMembers(obs.specs[field])) : obs.specs[field],obs => scopeOf(obs.specs,field));
  if (CarsCore.hasConflict(byScope)) {
    const warning = bi('strong','Sources disagree','来源有分歧');
    warning.className = 'conflict';
    cell.append(warning);
  }
  for (const obs of facts) {
    const [en,zh] = report(obs.specs,field);
    const {name,url} = evidence(catalogue,obs);
    const li = element('li');
    li.append((lang === 'zh' && zh ? zh : en) + ' · ',linkFor(name,url));
    if (lang === 'both' && zh && en !== zh) li.append(element('small',zh));
    if (obs.batch && obs.batch !== catalogue.batch) li.append(' · ' + plain('from','来自') + ' ' + obs.batch.slice(0,8));
    list.append(li);
  }
  if (list.childElementCount) cell.append(list);
  else cell.textContent = '—';
  return cell;
}
const groupOrder = [0,1,6,2,3,7,4,8,9,10,11,5];
function detailGroups() {
  return groupOrder.map(index => {
    const items = fields.filter(f => f.group === index && ![
      'trim','make','model','coverage','count','msrp','drive','price_basis','price_location','source','sources'
    ].includes(f.key));
    if (index === 1) items.push(price);
    return [groups[index], items];
  });
}
function openSheet(variant) {
  const box = $('#sheet-body');
  label($('#sheet-title'),...names(variant));
  label($('#close-sheet'),'Close','关闭');
  box.replaceChildren();
  for (const obs of variant.observations) {
    const source = evidence(data,obs);
    box.append(linkFor(source.name,source.url));
  }
  const pending = assess(indexRow(variant,data),Object.entries(state.filters)) || [];
  if (pending.length) {
    const note = element('div');
    note.className = 'pending-notice';
    note.append(bi('h3','Needs verification · '+pending.length,'待核实 · '+pending.length+' 项'));
    const list = element('div');
    for (const key of pending) list.append(bi('span',byKey[key].en,byKey[key].zh));
    note.append(list);
    box.append(note);
  }
  for (const [group, items] of detailGroups()) {
    const grid = element('dl');
    for (const f of items) {
      const parts = variant.observations.filter(o => valid(o.specs[f.key])).map(o => report(o.specs,f.key));
      if (f.key === 'model_year' && variant.model_year) parts.push([String(variant.model_year)]);
      if (f.key === 'registrations' && variant.registrations) parts.push([fmt(variant.registrations.count) + ' · ' + variant.registrations.fuel]);
      if (!parts.length) continue;
      const dd = element('dd');
      for (const pair of parts) dd.append(bi('div',...pair));
      grid.append(bi('dt',f.en,f.zh),dd);
    }
    if (grid.childElementCount) box.append(bi('h3',...group),grid);
  }
  $('#sheet').showModal();
  $('#sheet').scrollTop = 0;
}
function comparison() {
  const variants = data.variants.filter(v => selected.has(v.id));
  $('#comparison').hidden = $('#clear').hidden = view === 'fleet' || !variants.length;
  if ($('#comparison').hidden) return;
  const head = element('thead'), header = element('tr'), body = element('tbody');
  header.append(bi('th','Specification','参数'),...variants.map(v => bi('th',...names(v))));
  head.append(header);
  for (const f of detailGroups().flatMap(([,items]) => items)) {
    if (!variants.some(row => f === price ? row.observations.some(o => valid(o.specs.price_aud)) : entries(row,f.key,data).length)) continue;
    const tr = element('tr');
    tr.append(bi('th',f.en,f.zh));
    for (const v of variants) {
      if (f.key === 'registrations') {
        tr.append(element('td',v.registrations ? fmt(v.registrations.count)+' · '+v.registrations.fuel : '—'));
      } else if (f.key === 'model_year') tr.append(element('td',v.model_year || '—'));
      else tr.append(specCell(data,v,f.key));
    }
    body.append(tr);
  }
  $('#compare-table').replaceChildren(head,body);
}
function tableValue(item,key) {
  const row = item.row;
  if (key === 'trim') {
    const cell = element('th');
    const open = button(...names(row),() => openSheet(row));
    open.className = 'variant-link';
    const n = fieldCount(row);
    const hint = bi('span',n+' specs  ›', n+' 项参数');
    hint.className = 'spec-link';
    open.append(hint);
    if (item.pending?.length) {
      const pending = bi('span', item.pending.length+' to verify',item.pending.length+' 项待核实');
      pending.className = 'pending-flag';
      open.append(pending);
    }
    cell.append(open);
    return cell;
  }
  if (key === 'price_aud') {
    const cell = element('td');
    for (const obs of row.observations) {
      if (!valid(obs.specs.price_aud)) continue;
      const amount = element('b',aud.format(obs.specs.price_aud));
      cell.append(amount,bi('div',...words('price_basis',obs.specs.price_basis)));
      if (obs.specs.price_location) cell.append(element('div',obs.specs.price_location));
    }
    if (!cell.childElementCount) cell.textContent = '—';
    return cell;
  }
  const cell = element(key === 'model' ? 'th' : 'td');
  for (const v of item.values[key]) {
    const text = ['total','registrations'].includes(key) ? [fmt(v)] : words(key,v);
    if (key === 'fuels') text[0] += ' · ' + fmt(row.fuels[v]);
    if (key === 'fuels' && text[1]) text[1] += ' · ' + fmt(row.fuels[v]);
    const el = bi('div',...text);
    if (key === 'powertrain') el.className = 'fuel';
    cell.append(el);
  }
  if (!cell.childElementCount) cell.textContent = '—';
  return cell;
}
function render() {
  drawTags();
  const matches = findRows(rows,state);
  const fleet = view === 'fleet';
  const columns = state.columns.map(k => k === 'price_aud' ? price : byKey[k]).filter(f => f &&
    (['trim','model','make'].includes(f.key) || (matches.length ? matches : rows).some(item =>
      f === price ? item.row.observations.some(o => valid(o.specs.price_aud)) : item.values[f.key].length)));
  const head = $('#columns');
  head.replaceChildren();
  if (!fleet) head.append(bi('th','Compare','对比'));
  for (const f of columns) head.append(bi('th',f.en,f.zh));
  const results = $('#results');
  results.replaceChildren(...matches.slice(0,limit).map(({row},i) => {
    const tr = element('tr');
    if (!fleet) {
      const box = element('input');
      box.type = 'checkbox';
      box.setAttribute('aria-label',plain('Compare','对比') + ' ' + title(row));
      box.checked = selected.has(row.id);
      box.disabled = selected.size === 3 && !box.checked;
      box.onchange = () => {
        if (box.checked) selected.add(row.id); else selected.delete(row.id);
        render();
        results.querySelectorAll('input')[i]?.focus({preventScroll:true});
      };
      const pick = element('td');
      pick.className = 'pick';
      pick.append(box);
      tr.append(pick);
    }
    for (const f of columns) {
      const cell = tableValue(matches[i],f.key);
      cell.dataset.key = f.key;
      if (f.key !== 'trim') {
        const caption = bi('span',f.en,f.zh);
        caption.className = 'mobile';
        cell.prepend(caption);
      }
      tr.append(cell);
    }
    return tr;
  }));
  const count = fmt(matches.length);
  const pendingCount = fleet ? 0 : matches.filter(item => item.pending.length).length;
  const sum = fleet && fmt(matches.reduce((n,item) => n+item.row.total,0));
  const en = fleet ? count + (matches.length === 1 ? ' model' : ' models') + ' · ' + sum + ' registered vehicles'
    : count + (matches.length === 1 ? ' variant' : ' variants') + ' · ' + selected.size + ' of 3 selected';
  const zh = fleet ? count+' 个车系 · '+sum+' 辆在册车辆' : count+' 个版本 · 已选 '+selected.size+' / 3 个对比';
  label($('#status'),(data.demo ? 'Demo · ' : '')+en+(pendingCount ? ' · '+pendingCount+' need verification' : ''),
    (data.demo ? '演示 · ' : '')+zh+(pendingCount ? ' · '+pendingCount+' 个版本有待核实项' : ''));
  $('#empty').hidden = !!matches.length;
  $('#more').hidden = matches.length <= limit;
  comparison();
}
function sources() {
  const box = $('#sources');
  box.replaceChildren(bi('h2','Data sources','数据来源'));
  const {aaa,bitre,kia} = data.sources;
  if (kia) box.append(linkFor(kia.name,kia.url),bi('p',
    'Australian MY2026 and MY2027 grade specifications. Equipment varies by trim. Select a variant to view its specifications and source. Missing values have no verified entry.',
    '澳洲 2026 和 2027 年款分版本参数。点击车型名称查看已核实的参数和来源。缺失值表示暂无记录。'));
  if (!aaa || !bitre) {
    box.append(...Object.values(data.sources).map(s => linkFor(s.name,s.url)));
    return;
  }
  box.append(linkFor(aaa.name,aaa.url), bi('p',aaa.observed +
    '. MSRP includes GST and applicable luxury car tax, excluding on-road costs. Drive-away estimates are separate. Charging times depend on the reported conditions. Drive, seats and battery capacity are shown only when stated in the variant name.',
    '2026 年 7 月 30 日至 8 月 4 日。指导价含消费税及适用的豪车税，不含上路费用。预估落地价单列。充电时长需结合所列条件比较。驱动形式、座位数和电池容量仅提取自版本名称中的明确标注。'),
    linkFor(bitre.name,bitre.url),bi('p',bitre.observed +
    '. Passenger cars built since 2022, excluding unknown makes, models and years. Counts span all trims of a model and fuel type. A dash means no reported value.',
    '截至 2026 年 1 月 31 日，统计 2022 年起制造的乘用车，剔除品牌、车系或制造年份不明的记录。登记量按车系和动力类型汇总，涵盖全部版本。横线表示数据缺失。'),
    linkFor('CC BY 3.0 AU',bitre.license));
}
function redraw() {
  const fleet = view === 'fleet';
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en-AU';
  document.title = 'AU Cars · ' + plain('Australian car specs and registrations','澳洲汽车参数与登记');
  for (const el of document.querySelectorAll('[data-lang]')) el.setAttribute('aria-pressed',String(lang === el.dataset.lang));
  label($('#credits'),'Data sources','数据来源');
  label($('#specs-view'),'Vehicle specs','车型参数');
  label($('#fleet-view'),'Registrations','在册车辆');
  $('#views').hidden = !data.fleet?.length;
  $('#views').setAttribute('aria-label',plain('Catalogue','车辆目录'));
  $('#specs-view').setAttribute('aria-pressed',String(!fleet));
  $('#fleet-view').setAttribute('aria-pressed',String(fleet));
  label($('#heading'),...(fleet ? ['Registered passenger cars','乘用车登记统计'] : ['Compare car specs','澳洲车型参数对比']));
  $('#scope').hidden = !data.fleet;
  if (data.fleet) label($('#scope'),...(fleet
    ? ['BITRE · '+data.sources.bitre.observed+' · Passenger cars built since 2022.',
      '截至 2026 年 1 月 31 日，统计 2022 年起制造的在册乘用车。']
    : ['Detailed Kia specifications and AAA EV Index summaries. Select a variant to see its equipment.',
      '起亚澳洲版详细配置及 AAA 新能源简表。点击车型名查看参数，可按详细程度筛选。']));
  label($('#search-label'),'Search','搜索');
  $('#search').value = state.q;
  $('#search').placeholder = fleet ? plain('Make / model','品牌 / 车系') : plain('Model / trim','车型 / 版本');
  label($('#reset'),...(fleet ? ['Reset','重置'] : ['Restore defaults','恢复默认筛选']));
  label($('#clear'),'Clear comparison','清空对比');
  label($('#comparison-title'),'Selected variants','已选车型');
  label($('#more'),'Show more','显示更多');
  label($('#empty'),'No matches. Remove a filter or reset your search.','没有符合条件的车辆。可移除条件或重置筛选。');
  $('#vehicles').setAttribute('aria-label',fleet ? plain('Registered cars','在册车辆') : plain('Vehicle variants','车型版本'));
  quick();
  buildCorePanel();
  tools();
  render();
  sources();
}
function switchView(next) {
  view = next;
  activeTool = activeField = '';
  views[view] ??= initView(view === 'fleet');
  const current = views[view];
  rows = current.indexed;
  fields = current.visible;
  state = current.config;
  for (const f of fields) f.choices = current.choices[f.key];
  limit = 50;
  redraw();
}
function setup(catalogue) {
  data = catalogue;
  const saved = readLocal('language','both');
  if (['both','en','zh'].includes(saved)) lang = saved;
  for (const el of document.querySelectorAll('[data-lang]')) el.onclick = () => {
    lang = el.dataset.lang;
    storeLocal('language',lang);
    redraw();
  };
  $('#specs-view').onclick = () => switchView('specs');
  $('#close-sheet').onclick = () => $('#sheet').close();
  $('#fleet-view').onclick = () => switchView('fleet');
  $('#search').oninput = e => { state.q = e.target.value; limit = 50; render(); };
  $('#more').onclick = () => { limit += 50; render(); };
  $('#reset').onclick = resetView;
  $('#clear-filters').onclick = clearFilters;
  $('#core-title').onclick = () => {
    const groups = $('#core-groups');
    groups.hidden = !groups.hidden;
    $('#core-title').setAttribute('aria-expanded',String(!groups.hidden));
  };
  $('#clear').onclick = () => { selected.clear(); render(); };
  switchView('specs');
  $('#filters').hidden = false;
}

fetch('./catalogue.json', { cache: 'no-cache' }).then(response => {
  if (!response.ok) throw new Error('Catalogue unavailable');
  return response.json();
}).then(setup).catch(() => {
  label($('#status'),'The vehicle catalogue is currently unavailable.','暂时无法加载车辆数据。');
});

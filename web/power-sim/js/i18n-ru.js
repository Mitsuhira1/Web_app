/* 操作盤の表記のロシア語(2026-12-07 ユーザーの指示「言語は日英露」)。各ページの言葉の置き換え(_render)が、
 * 英語の字をロシア語に置き換える。キーはすべて英語。
 *   1) PH: 決まった言い回し(長い方から先に置き換える。ソ連の盤の呼び名: ГЦН・САОР・СУЗ・БЩУ など)
 *   2) W : 単語(残った英語の単語を 1 つずつ)。記号・番号(LIC-101 など)・単位はそのまま
 * 表に無い単語しか無い字は英語のまま。ボタンの大きさは日本語・英語で決まる(js/lang-lock.js)ので、ソ連の盤のように略して短くする。 */
(function () {
  "use strict";
  var PH = { "COAL /": "УГОЛЬ /", "FEED PUMP FAIL": "ПЭН ПОВРЕЖД.", "STM LINE HAMMER": "ГИДРОУДАР", "Xe HI": "Xe ВЫС.", "MSIV CLOSED": "БЗОК ЗАКР.", "PUMP FAIL": "НАСОС ПОВР.", "CWP FAIL": "ЦН ПОВР.", "UPPER OVERFLOW": "ПЕРЕЛИВ ВБ", "UNIT TRIP": "ОТКЛ. БЛОКА", "OIL PRESS LO": "ДАВЛ. МНУ Н", "COAL / COMB": "ТОПЛИВО", "EXC AVR": "АРВ",
    "EXCIT": "ВОЗБ.", "SYNC SW": "СИНХР.", "EDG-A SPD": "ДГ-A ОБ.", "EDG-B SPD": "ДГ-B ОБ.", "EDG-H SPD": "ДГ-H ОБ.", "EDG SPD": "ОБ. ДГ", "DG SPD": "ОБ. ДГ",
    "ROLE NOT CHANGED": "РОЛЬ НЕ ИЗМЕНЕНА",
    "OVERTORQUE": "ПЕРЕГР.", "FIELD CREW": "ПЕРСОНАЛ", "SEND": "ПОСЛ.", "AIR COMPRESSORS": "КОМПРЕССОРЫ",
    "HRSG HP DRUM LEVEL HI-HI: FEED ISOLATED": "УРОВЕНЬ БАР. ВД КУ ОЧЕНЬ ВЫСОК.: ПИТАНИЕ ОТКЛ.", "HRSG HP DRUM LEVEL HI-HI: ST TRIP": "УРОВЕНЬ БАР. ВД КУ ОЧЕНЬ ВЫСОК.: ОТКЛ. ПТ",
    "TURB BEARING": "ПОДШ. ТУРБИНЫ", "TURB BEARING FAILED": "ПОДШ. ТУРБИНЫ НЕИСПР.", "GENERATOR FAILED": "ГЕНЕРАТОР НЕИСПР.", "TURBINE NOT AT SPEED": "ТУРБИНА НЕ НА НОМИН. ОБОРОТАХ", "EXCITATION AVR ON REQUIRED": "НУЖНО ВКЛ. АРВ", "STATOR TEMP HIGH (>120℃): TURBINE TRIP": "ТЕМП. СТАТОРА ВЫСОК. (>120℃): ОТКЛ. ТУРБ.", "STATOR CW FAULT": "ОХЛ. СТАТОРА НЕИСПР.", "NO FIRE (GOES IN AT IGNITION)": "НЕТ ФАКЕЛА (ВКЛ. ПРИ РОЗЖИГЕ)", "MFT: FLAME LOSS (LOW COAL, NO OIL SUPPORT)": "ОСТАНОВ КОТЛА: ПОГАС ФАКЕЛ", "LOAD REJECTION: FUEL CUT TO 25 %": "СБРОС НАГРУЗКИ: ТОПЛИВО ДО 25 %", "OIL SUPPORT ON": "ПОДСВЕТКА МАЗУТОМ ВКЛ.", "OIL SUPPORT OFF": "ПОДСВЕТКА МАЗУТОМ ОТКЛ.", "REVERSE POWER RELAY OPERATED": "СРАБ. РЕЛЕ ОБРАТНОЙ МОЩН.", "MOTOR BFP STARTED": "ЭПН ПУЩЕН", "MOTOR BFP STOPPED": "ЭПН ОСТАНОВЛЕН", "MOTOR BFP START FAILED": "ЭПН: ОТКАЗ ПУСКА", "MOTOR BFP AUTO START": "ЭПН: АВТОПУСК", "TURBINE BYPASS MANUAL OPEN": "БРОУ ОТКР. ВРУЧНУЮ", "TURBINE BYPASS BACK TO AUTO": "БРОУ НА АВТОМАТЕ", "HOTWELL LEVEL LOW": "НИЗК. УРОВЕНЬ КОНДЕНСАТА", "CONDENSATE PUMP IS STOPPED": "КЭН СТОИТ", "OVER LIMIT": "ВЫШЕ НОРМЫ", "MFT / NO FIRE (PURGE & IGNITION REQUIRED)": "НЕТ ФАКЕЛА (НУЖНЫ ПРОДУВКА И РОЗЖИГ)", "BUNKER LEVEL LOW": "НИЗК. УРОВЕНЬ БУНКЕРА", "PAF REQUIRED": "НУЖЕН ВПВ", "MAIN STEAM TEMP LOW": "ТЕМП. СВЕЖ. ПАРА НИЗК.", "SPEED NOT WITHIN RATED ±1%": "ОБОРОТЫ ВНЕ НОМИН. ±1%",
    "TEMP LIMIT, OUTPUT SHORT 90 s: RUNBACK (LOAD LOWERED)": "ОГРАНИЧ. ТЕМП. 90 с: РАЗГРУЗКА (НАГРУЗКА СНИЖЕНА)", "RUNBACK: TEMP LIMIT PERSISTS, LOAD LOWERED": "РАЗГРУЗКА: ОГРАНИЧ. ТЕМП. СОХРАНЯЕТСЯ, НАГРУЗКА СНИЖЕНА", "STACK NOx HIGH 5 min: LOAD LOWERED (NOx PROTECTION)": "NOx В ТРУБЕ ВЫС. 5 мин: НАГРУЗКА СНИЖЕНА (ЗАЩИТА ПО NOx)", "FLUE GAS OVER LIMIT 5 min: LOAD LOWERED (EMISSION PROTECTION)": "ДЫМ. ГАЗЫ ВЫШЕ НОРМЫ 5 мин: НАГРУЗКА СНИЖЕНА (ЗАЩИТА ПО ВЫБРОСАМ)", "CANNOT LOAD (DAMAGED)": "НЕ ЗАГРУЖ. (ПОВРЕЖД.)", "SLOT $1 IS DAMAGED, CANNOT LOAD": "СЛОТ $1 ПОВРЕЖДЁН, ЗАГРУЗКА НЕВОЗМОЖНА", "GT BEARING BURNT (RUN WITHOUT LUBE OIL)": "ПОДШИПНИК ГТ СГОРЕЛ (РАБОТА БЕЗ МАСЛА)", "ST AT REST (SSS CLUTCH CANNOT ENGAGE)": "ПТ СТОИТ (МУФТА SSS НЕ ВКЛЮЧИТСЯ)", "HP DRUM WATER CARRIED INTO ST: BLADE / BEARING DAMAGE": "ЗАБРОС ВОДЫ В ПТ: ПОВРЕЖД. ЛОПАТОК И ПОДШ.",
    "GLAND STEAM IS OFF": "НЕТ ПАРА НА УПЛОТНЕНИЯ", "SEPARATOR / MAIN STEAM SAFETY VALVES": "ПРЕДОХР. КЛАПАНЫ БС / ОСТР. ПАРА", "DAMAGED BY WATER (ECCS OVERFILL)": "ПОВРЕЖДЁН ВОДОЙ (ПЕРЕЛИВ САОР)", "OVERSPEED": "РАЗНОС", "FLOODED (DEAERATOR LEVEL EMERG. HIGH)": "ЗАЛИТ (АВАР. УРОВЕНЬ ДЕАЭРАТОРА)", "CONDENSATE pH LOW": "pH КОНДЕНСАТА НИЗК.", "MAKEUP PUMP START FAILURE": "ОТКАЗ ПУСКА ПОДПИТ. НАСОСА", "DM WATER TANK LEVEL TOO LOW": "НИЗК. УРОВЕНЬ БАКА ОБЕССОЛ. ВОДЫ", "ECCS DIESEL SPEED HIGH": "ОБОРОТЫ ДГ САОР ВЫСОК.",
    "FIELD CURRENT": "ТОК ВОЗБ.", "EXCITATION HIGH": "ВОЗБУЖД. ВЫСОК.", "EXCITATION LOW": "ВОЗБУЖД. НИЗК.", "EXCITATION": "ВОЗБУЖД.", "STATOR COOLING": "ОХЛ. СТАТОРА", "STAT COOL": "ОХЛ. СТАТ.", "PERF HEATER": "ПОДОГРЕВ.", "NH3 INJ": "ВПРЫСК NH3", "CONT BLDN": "НЕПР. ПРОД.", "FUEL CHANNELS": "ТОПЛ. КАНАЛЫ", "H2 PRESS": "ДАВЛ. H2",
    "DG SPEED SET": "УСТ. ОБОР. ДГ", "HEPA BYPASS OPEN": "БАЙПАС HEPA ОТКР.", "SYNCHROSCOPE OFF": "СИНХРОНОСКОП ОТКЛ.", "EXHAUST TEMP": "Т ВЫХЛОПА", "BYPASS VLV": "БАЙПАС",
    "IN SVC": "ВВЕД.", "LOG": "ЗАП.", "INJ": "ВПР.", "IN SERVICE": "ВВЕДЕНА", "MULTI": "СЕТЬ", "MAIN STEAM VLV": "ГПЗ", "FIRE": "ЗАЖ.", "LOAD UP": "НАГР.", "COND VAC": "ВАК. КОНД.", "EGT LIMIT": "ОГР. Т", "OIL PRESS": "Р МАСЛА", "GAS PRESS": "Р ГАЗА", "PWR OP": "РАБ.", "USE": "РАБ.", "SPENT": "ОТРАБ", "HEAT UP": "НАГР.", "RUN UP": "РАЗГ.", "SOAK": "ПРОГ.", "SYNC OK": "СИНХ.", "ON LOAD": "ПОД НАГР.", "REACTOR LEVEL": "УР. РЕАКТ.","RX LEVEL NARROW":"УР. РЕАКТ. УЗК.","WIDE":"ШИРОКИЙ","FUEL Z":"ТОПЛ.", "REACTOR PRESS": "Р РЕАКТ.", "PRESS SET": "Р ЗАД.", "LOWER": "НИЖЕ", "RAISE": "ВЫШЕ", "LEVEL SET": "УР. ЗАД.", "DUMP P SET": "Р ЗАД. БРУ", "VALVE POS": "ПОЛ. КЛ.", "RAMP RATE": "ТЕМП", "COOLANT TEMP": "Т ВОДЫ", "FUEL MAX": "ТВЭЛ МАКС", "SHUT": "ЗАКР", "TH CORR": "КОРР. Т", "DRIVE": "ПРИВОД", "GROUP": "ГРУППА", "HP": "ЦВД", "LP1": "ЦНД-1", "LP2": "ЦНД-2", "LP3": "ЦНД-3", "LP4": "ЦНД-4", "MOISTURE SEP REHEATER": "СПП", "MAIN STEAM": "ОСТРЫЙ ПАР", "IV":"ЗАСЛ. ЦНД","TO COND PUMPS":"К КОНД. НАСОСАМ","MUTE":"ЗВУК ОТКЛ","LINK":"СТЫК","PULL":"ИЗВЛ","TG RESET":"ТГ СБР.","GEN OUTPUT": "МОЩН. ГЕН.", "MOTOR P-1": "ЭПН-1", "MOTOR P-2": "ЭПН-2", "INJ VALVE": "ВПРЫСК", "INJ V": "ВПРЫСК", "TURNING GEAR": "ВПУ", "CONTROL OIL": "МАСЛО РЕГ.", "AIR ADM": "ВОЗДУХ", "BREAKER": "ВЫКЛЮЧ.", "DISPATCH": "ДИСП.", "AIR EJECTOR": "ЭЖЕКТОР", "DEMAND SET": "ЗАДАНИЕ",
    "AUX STEAM": "ПАР С.Н.", "NO AUX STEAM": "НЕТ ПАРА С.Н.", "BACKTRACK": "ОТКАТ", "GO BACK": "НАЗАД",
    "COVER GAS CIRCULATOR": "ГАЗОДУВКА АЗОТНО-ГЕЛ.", "COVER GAS MOISTURE HIGH": "ВЛАЖН. ГАЗА ВЫСОКАЯ", "GRAPHITE TEMP HIGH": "Т ГРАФИТА ВЫСОКАЯ", "BREACH (GRAPHITE OVERHEAT)": "РАЗРЫВ (ПЕРЕГРЕВ ГРАФИТА)",
    "COVER GAS": "АЗОТНО-ГЕЛ. СМЕСЬ", "HE FRACTION": "ДОЛЯ He", "He FRACTION": "ДОЛЯ He", "HE ADJUST": "РЕГ. He",
    "DM WATER PLANT STOPPED (RESIN EXHAUSTED)": "ХВО ОСТАНОВ (СМОЛА ИСТОЩЕНА)", "DM WATER RESIN REGENERATED": "ХВО СМОЛА РЕГЕНЕРИРОВАНА", "DM WATER CONDUCTIVITY HIGH": "ЭЛ.ПРОВ. ОБЕССОЛ. ВОДЫ ВЫС.", "DM WATER TANK LOW": "БАК ОБЕССОЛ. ВОДЫ НИЗК.", "DEMINERALIZED WATER": "ХВО", "PMW": "ДИСТ.", "SAFETY SYSTEMS": "СИСТ. БЕЗОП.", "HEATER": "ПОДОГР.", "NH3 INJECTION VLV": "КЛАПАН NH3", "DM WATER TANK": "БАК ОБЕССОЛ. ВОДЫ", "RESIN EXHAUSTED": "СМОЛА ИСТОЩЕНА", "RESIN LEFT": "РЕС.СМОЛЫ", "PRODUCE": "ВЫРАБОТКА", "GRAPHITE TEMP": "Т ГРАФИТА", "MOISTURE": "ВЛАЖНОСТЬ", "CIRCULATOR": "ГАЗОДУВКА",
    "UPR RES": "ВБ", "LWR RES": "НБ", "UPPER RES": "ВБ", "LOWER RES": "НБ", "UPPER RESERVOIR": "ВЕРХН. БАССЕЙН", "LOWER RESERVOIR": "НИЖН. БАССЕЙН",
    "PUMP STOP": "НАСОС СТОП", "PUMP START": "ПУСК НАС.", "PUMP INHIBITED": "НАСОС ЗАПРЕТ",
    "ISOL": "ОТКЛ", "PUMP": "НАС.", "STBY": "РЕЗ.", "NEW FUEL": "СВЕЖ. ТВС", "LOAD FUEL": "ЗАГР. ТВС", "DECAY HEAT": "ОСТ. ТЕПЛО", "DRIVE TEMP": "Т ПРИВОДА",
    "REACTIVITY": "РЕАКТИВН.", "ROD POSITION": "ПОЛОЖ. РО", "ROD POSITION (SELSYN)": "ПОЛОЖ. РО (СЕЛЬСИН)", "CPS COOLANT": "ВОДА СУЗ", "REGEN": "РЕГЕН",
    "SPEED CONTROL": "РЕГ. ОБОР.", "WORK REQ": "НАРЯД", "WORK": "НАРЯД", "REQ": "ВЫДАТЬ", "RENEW": "СМЕНА", "SWAP": "СМЕНА", "DETACH": "ОТЦЕП", "CRD HYDRAULICS": "ГИДРОПРИВОД", "POWER OP": "НА МОЩН.",
    "AVAIL OUTPUT": "ДОСТ. МОЩН.", "LOAD SETPOINT": "ЗАДАН. НАГР.", "AMBIENT SET": "Т НАР. ЗАД.", "AMBIENT TEMP": "Т НАРУЖН.",
    "LUBE OIL": "МАСЛО СМ.", "LUBE OIL P-A": "МН-А", "LUBE OIL P-B": "МН-Б", "LUBE OIL PRESS": "Р МАСЛА", "LUBE OIL PRESS LO": "Р МАСЛА НИЗК.",
    "FUEL GAS": "ТОПЛ. ГАЗ", "FUEL GAS VLV": "ГАЗ. КЛАПАН", "FUEL GAS PRESS": "Р ГАЗА", "FUEL GAS PRESS LO": "Р ГАЗА НИЗК.",
    "MAIN CIRC PUMP": "ГЦН", "MAIN CIRCULATION PUMP": "ГЦН", "MAIN CIRCULATION": "ГЛ. ЦИРКУЛЯЦИЯ", "FORCED CIRCULATION": "ПРИНУД. ЦИРКУЛЯЦИЯ",
    "HP LEVEL": "УР. ЦВД", "MAIN CONTROL": "ГЛ. ПУЛЬТ", "WATERWAY / P-T": "ВОДОВОД / НТ", "6 UNITS / AUX / GIS": "АГРЕГ. / КРУЭ", "SYSTEM BOARD": "СХЕМА", "GUIDE BRG": "НАПР. ПОДШ.", "PUMP INPUT": "МОЩН. НАСОСА", "MAIN PANEL": "ГЛ. ПУЛЬТ", 
    "CONTROL RODS": "СТЕРЖНИ СУЗ", "CONTROL ROD": "СТЕРЖЕНЬ СУЗ", "CORE DMG": "ПОВР. АЗ",
    "COLD SHUTDOWN": "ХОЛОДН. ОСТАНОВ", "COLD SD": "ХОЛ. ОСТАНОВ", "COLD STOP": "ХОЛ. ОСТАНОВ", "HOT STBY": "ГОР. РЕЗ.", "HOT STANDBY": "ГОР. РЕЗЕРВ",
    "HOT ZERO": "МКУ", "AT RATED POWER": "НОМИН. МОЩНОСТЬ",
    "BUZZER STOP": "СНЯТЬ ЗВУК", "LAMP TEST": "ТЕСТ ЛАМП", "DRUM LVL IND mm": "УР. БАР. ПОК. mm", "DRUM LVL ACT mm": "УР. БАР. ФАКТ mm", "DRUM PRESS MPa×10": "Р БАР. MPa×10", "RE-SYNC": "ВКЛ. СЕТЬ", "AIR ADM OFF": "ВОЗД. ОТКЛ", "AIR ADM ON": "ВОЗД. ВКЛ", "PUMP-TURB": "НАС.-ТУРБ.", "INLET OPEN": "ВХ. ОТКР", "INLET CLOSE": "ВХ. ЗАКР", "CLEAR": "СТЕР.", "LIGHT": "ЗАЖ.", "BPV OPEN": "БРУ ОТКР", "WARM OFF": "ПРОГР ОТКЛ", "SYNC": "ВКЛ. СЕТЬ", "TB START": "ТУРБ ПУСК", 
    "INITIAL CONDITION": "НАЧ. СОСТОЯНИЕ", "INITIAL COND": "НАЧ. СОСТ.", "INIT COND": "НАЧ. СОСТ.", "INITIAL STATE": "НАЧ. СОСТ.",
    "SIM RATE": "СКОРОСТЬ", "SIM SPEED": "СКОРОСТЬ", "LANGUAGE": "ЯЗЫК", "MENU": "МЕНЮ", "MANUAL": "РУЧН.", "MANUAL TRIP": "РУЧН. ОТКЛ.",
    "CIRC WATER": "ЦИРК. ВОДА", "CW FLOW": "РАСХ. ЦВ", "CIRC FLOW": "РАСХОД КМПЦ", "FEED PUMPS": "ПЭН", "FEED PUMP": "ПЭН", "CONDENSATE PUMPS": "КОНД. НАСОСЫ", "CONDENSATE PUMP": "КОНД. НАСОС",
    "FEED REG V": "РПК", "FEED CTRL VLV": "РПК", "FEED CONTROL": "РЕГ. ПИТАНИЯ", "FEED CTRL": "РЕГ. ПИТ.", "FEED VALVE": "ПИТ. КЛАПАН", "FEED VLV": "ПИТ. КЛАП.", "FW VLV": "РПК", "GOV VLV": "РК ТУРБ.", "GUIDE VANE": "НАПР. АППАРАТ",
    "BUS VOLT LO": "НАПР. ШИН НИЗ.", "SI ACTUATED": "АВАР. ВПРЫСК", "AFD DEV": "АКС. ОФСЕТ", "ROD BLK / PERMIT": "ЗАПРЕТ ИЗВЛ.", "COND VAC LO": "ВАК. КОНД. НИЗ.", "RCP SEAL ABN": "УПЛОТН. ГЦН", "MSR / VIB HI": "СПП / ВИБР. ВЫС.", "RWST/CCW ABN": "RWST / CCW", "CST LEVEL LO": "УР. CST НИЗ.", "ST BEARING / LP BLADES": "ПОДШИПН. ПТ / ЛОП. ЦНД",
    "TURBINE TRIP": "ОТКЛ. ТУРБИНЫ", "TG TRIP": "ОТКЛ. ТГ", "TG STOP": "ОТКЛ. ТГ", "TG RESET": "ТГ СБР.", "GT TRIP": "ОТКЛ. ГТ",
    "AZ RESET": "СБРОС АЗ", "AZ-5 ACTUATE": "АЗ-5 СРАБ.", "AZ-5 PROTECTION": "ЗАЩИТА АЗ-5", "AUTO SCRAM": "АВТ. АЗ",
    "SHUTDOWN COOLING": "РАСХОЛАЖИВАНИЕ", "WON'T": "НЕ", "IN MACHINE": "В РЗМ",
    "VACUUM BREAKER": "СРЫВ ВАКУУМА", "HOT LEG": "ГОР. НИТКА", "COLD LEG": "ХОЛ.НИТКА", "EMERGENCY SYSTEMS": "АВАРИЙН. СИСТЕМЫ",
    "FIELD REPORTS": "ДОКЛАДЫ С МЕСТА", "FIELD EQUIPMENT TROUBLE LOG": "ЖУРНАЛ НЕИСПРАВНОСТЕЙ ОБОРУДОВАНИЯ", "NO OPEN REPORT": "НЕТ ОТКР. СООБЩ.", "SELF REPAIR": "СВОИМИ СИЛАМИ", "CONTR. REPAIR": "ПОДРЯДЧИК", "REPLACEABLE ANYTIME": "ЗАМЕНА В ЛЮБОЕ ВРЕМЯ", "STATUS / FAULT": "СОСТОЯНИЕ / НЕИСПРАВНОСТЬ", "SHIFT 2 MAINT.": "СМЕНА 2, РЕМ. БРИГАДА", "FORM M-64-01": "ФОРМА ТО-64-01", "SEAL": "ОТМЕТКА", "NORMAL": "НОРМА", "BYPASS": "ВЫВЕД.", "INTERLOCK": "БЛОКИРОВКА", "BYPASSED": "ВЫВЕДЕНА", "TURBINE BEARING": "ПОДШИПНИК ТУРБИНЫ", "BURNT (BEARING TEMP HIGH)": "ВЫПЛАВКА (Т ПОДШ. ВЫС.)", "DAMAGED (ENGAGED WHILE ROTATING)": "ПОЛОМКА (ВКЛ. НА ХОДУ)", "RUPTURED (EXHAUST PRESS HIGH)": "РАЗРЫВ (Р ВЫХЛОПА ВЫС.)", "CAVITATION (SEP. LEVEL LOW)": "КАВИТАЦИЯ (УР. БС НИЗК.)", "START BLOCKED (SEP. LEVEL LOW)": "ПУСК ЗАПРЕЩЁН (УР. БС НИЗК.)", "TARGET": "ЗАДАНИЕ", "HOLD SPEED": "УДЕРЖ. ОБОР.", "DIFF PRESS": "ПЕРЕПАД", "COUNT": "КОЛ-ВО", "EXPORT FILE": "В ФАЙЛ", "IMPORT FILE": "ИЗ ФАЙЛА",
    "RUN": "РАБ.", "START": "ПУСК", "STOP": "СТОП", "OPEN": "ОТКР", "CLOSE": "ЗАКР", "AUTO": "АВТ", "MAN": "РУЧ", "ON": "ВКЛ", "OFF": "ОТКЛ", "RESET": "СБР.", "ALL": "ВСЕ",
    "LVL HI-HI": "УР. ВВ", "LVL LO-LO": "УР. НН",
    "STANDBY": "РЕЗЕРВ", "HI-HI": "ВВ", "DOWN SCALE": "НИЖЕ ШК.", "HI": "ВЫС.", "LO-LO": "НН", "THERMAL PWR": "ТЕПЛ. МОЩН.", "LOW PWR": "НИЗК. МОЩН.", "1-ELEMENT": "1-ИМП.", "3-ELEMENT": "3-ИМП.", "1-ELEM": "1-ИМП.", "1 ELEM": "1 ИМП.", "3 ELEM": "3 ИМП.", "3-ELEM": "3-ИМП.", "STEAM-WATER": "ПАРОВОД.", "LOAD SET": "ЗАДАН. НАГР.",
    "ACK": "КВИТ", "ALARM ACK": "КВИТ", "AIR ALL OFF": "ВОЗД. ВСЕ ОТКЛ", "AIR ALL ON": "ВОЗД. ВСЕ ВКЛ", "AIR AUTO": "ВОЗД. АВТ", "ALL GROUPS": "ВСЕ", "ALL RODS": "ВСЕ", "BORATION": "БОРИР.", "DILUTION": "РАЗБАВ.",
    "CHART FEED": "ПРОТ.", "CLEAR TREND": "СБР. ТРЕНД", "CLOSED": "ЗАКР.", "OPENED": "ОТКР.", "CMD": "ЗАД", "CMD STEP": "ЗАД. ШАГ",
    "CONDENSATE / FEED": "КОНД. / ПИТ.", "FEED / CONDENSATE": "ПИТАНИЕ / КОНД.", "TURBINE / CONDENSER": "ТУРБИНА / КОНД.", "CORE / FUEL": "АЗ / ТВС", "RECORDS / MAINT": "ЖУРНАЛ / ТО",
    "PIPING": "ТРУБЫ", "SAVE / LOAD": "СОХР./ЗАГР.", "CONNECT": "СТЫК.", "EXTRACT": "ИЗВЛ.", "DIAGRAM": "СХЕМА", "SYSTEM DIAGRAM": "СХЕМА", "SYSTEMS": "СИСТЕМЫ", "MONITOR": "ОБЗОР", "SECTION": "УЧАСТОК", "MAIN CIRCULATION": "КМПЦ", "STEAM / TURBINE": "ПАР / ТУРБИНА", "CONDENSATE / FEED": "КОНД. / ПИТ.", "ECCS / SHUTDOWN COOLING": "САОР / РАСХОЛ.",
    "SPEED A": "ОБОР. А", "SPEED B": "ОБОР. Б", "SPD SEL A": "ВЫБ. ОБ. А", "OUTLET ℃": "ВЫХОД ℃", "FLOW t/h": "РАСХОД t/h", "SPD SEL B": "ВЫБ. ОБ. Б", "FAST": "БЫСТ", "SLOW": "МЕДЛ", "MED": "СРЕД", "STD": "СТД", "FEED VLV AUTO": "РПК АВТ", "FLOW CTRL AUTO": "РЕГ. РАСХ. АВТ", "FLOW CTRL": "РЕГ. РАСХ.",
    "GROUP A": "ГР. A", "GROUP B": "ГР. B", "GROUP C": "ГР. C", "GROUP D": "ГР. D", "HP IN": "ЦВД", "LP IN": "ЦНД", "RATED": "НОМ.", "IGNITION": "ЗАЖИГ.",
    "LOAD REJ": "СБР. НАГР", "OUT": "ВЫХ", "IN": "ВВОД", "TURB GEN": "ТУРБОГЕНЕРАТОР", "GR D": "ГР. D", "GR A": "ГР. A", "GR B": "ГР. B", "FW AUTO": "РПК АВТ", "PURGE START": "ПУСК ПРОД.", "RESYNC": "СИНХР.", "ROLL": "РАЗГ.", "STM BYPASS OPEN": "БРУ ОТКР", "TEST": "ТЕСТ",
    "WARMING OFF": "ПРОГР. ОТКЛ", "SETTINGS": "НАСТР.",
    "FLOW": "РАСХ.", "HP LVL": "УР. ВД", "BLEED": "ОТБОР", "SYNC ST": "СИНХР.", "SALES": "ПРОДАЖА", "CHEM/DM": "ХИМ/ВОДА", "PULSE CLEAN": "ПРОДУВКА", "DISENGAGE": "ОТКЛ.", "DIFFUSION": "ДИФФУЗ.", "POWER LOST": "НЕТ ПИТ.", "OFFSITE POWER": "ВНЕШ. ПИТ.", "EOH": "ЭКВ. ЧАСЫ",
    "TURBINE GENERATOR": "ТУРБОГЕНЕРАТОР", "POWER SET": "N ЗАД.", "CORE DAMAGE": "ПОВР. АЗ",
    "LOAD SET": "НАГР.", "FEED FLOW": "РАСХОД ПВ", "STEAM FLOW": "РАСХОД ПАРА", "RECORDER": "ЗАПИСЬ", "GT OUTPUT": "МОЩН. ГТ", "ST OUTPUT": "МОЩН. ПТ", "OUTPUT": "МОЩН.", "FROM FEED": "ОТ ПВ", "CONDENSATE STORAGE": "ЗАПАС КОНДЕНСАТА", "LEVEL VALVE": "КЛАПАН УР.", "SDC HX": "ТО РАСХ.", "UNITS RUNNING": "В РАБОТЕ", "REACTOR COOLANT PUMPS": "ГЦН", "SHUTDOWN GROUP": "ГР. ОСТАНОВА", "PANEL LIGHT": "СВЕТ ЩИТА", "FUEL TEMP HI": "Т ТОПЛ. ВЫС.", "LETDOWN VLV": "КЛ. ПРОДУВКИ", "COLD SD": "ХОЛ. ОСТ.",
    "PRIMARY COOLANT": "1-Й КОНТУР", "EXTRACTION": "ОТБОР", "DRYWELL DW": "ГЕРМОЗОНА DW", "SUPPRESSION POOL": "БАРБОТЕР", "VOID FRAC": "ПАРОСОД.", "APRM PWR": "МОЩН. АЗ", "GROSS MW": "БРУТТО MW", "NET MW": "НЕТТО MW", "PRESS RATIO": "СТЕП. СЖАТ.", "SHUTOFF V": "ОТСЕЧ. КЛ.", "IGNITED": "ФАКЕЛ", "RECOVERED": "УТИЛИЗ.", "HRSG TRIPLE-PRESSURE": "КОТЕЛ-УТИЛИЗАТОР КУ", "UPPER / LOWER RESERVOIRS": "ВЕРХН. / НИЖН. БАССЕЙНЫ", "GEN-MOTORS / 500kV BUS": "ГЕН.-ДВИГ. / ШИНА 500кВ", "500kV BUS": "ШИНА 500кВ", "INTAKE GATE": "ЗАТВОР ВБ", "TAILRACE GATE": "ЗАТВОР НБ", "GROSS HEAD": "СТАТ. НАПОР", "HEAD LOSS": "ПОТЕРИ НАП.", "SURGE HEAD": "ГИДРОУДАР", "MAIN XFMR": "ГЛ. ТРАНСФ.", "MILLS": "МЕЛЬН.", "DRAFT": "ТЯГА", "LP HTR": "ПНД", "HP HTR": "ПВД", "SAT TEMP": "Т НАС.", "CW TEMP": "Т ЦИРК.", "COLD RH": "ХОЛ. П/П", "CAV MARGIN": "ЗАП. КАВ.", "LOWER DAM": "НИЖН. ПЛОТИНА", "UPPER DAM": "ВЕРХН. ПЛОТИНА", "15-STG": "15 СТ.", "4-STG": "4 СТ.", "JET PUMPS": "СТРУЙН. НАСОСЫ", "OIL COOLER": "МАСЛООХЛ.", "OUTLET DMP": "ВЫХ. ШИБЕР", "DAMPER": "ШИБЕР", "EXH. DAMPER": "ШИБЕР ВЫТ.", "BURNUP MARGIN": "ЗАПАС ВЫГОР.", "ATM": "АТМ.", "NEUTRON MON": "НЕЙТР. КОНТР.", "COUNT RATE": "СКОР. СЧЕТА", "LOG FLUX": "LOG FLUX", "LOG N": "LOG N", "PERIOD T": "ПЕРИОД T", "SUR": "СК. ПУСКА", "DBL TIME": "ВР. УДВОЕН.", "COOL TEMP": "Т ТЕПЛ.", "FUEL TEMP": "Т ТОПЛ.", "GRAPH TIP": "ГРАФ. ВЫТ.", "DIFF WORTH": "ДИФФ. ЭФФ.", "PRED Δρ": "ПРОГН. Δρ", "ROD POS": "ПОЗ. РО", "ROD SPD": "СКОР. РО", "CTR": "ЦЕНТР", "VOID": "ПУСТОТ."
  };
  // 1 語だけの札にだけ使う短い言い方(長い言い回しの中では使わない)
  var EX = { "FEED": "ПИТ.", "DEMAND": "НАГР.", "RODS": "СТ." };   // RODS だけの字 = ORM の単位(本)。ソ連の盤の略「ст.」(стержней)
  var W = {
    ABS: "АБС", ACC: "ГЕ", ACCEL: "РАЗГ.", ACCUMULATOR: "ГИДРОЕМКОСТЬ", ACID: "КИСЛОТА", ACT: "ФАКТ", ACTIVE: "АКТИВ.", ACTUATE: "СРАБОТКА", ACTUATED: "СРАБОТАЛА",
    ADM: "ПОДАЧА", AIR: "ВОЗДУХ", AIRFLOW: "РАСХОД ВОЗД.", ALARM: "СИГНАЛ", ALARMS: "СИГНАЛЫ", ALL: "ВСЕ", ALM: "СИГН.", AMBIENT: "НАРУЖН.", AND: "И", APPARENT: "КАЖУЩ.",
    ASSY: "ТВС", AT: "НА", AUTO: "АВТ", AUX: "ВСПОМ.", AVAIL: "ДОСТУПН.", AVG: "СРЕДН.", BALANCE: "БАЛАНС", BEARING: "ПОДШИПНИК", BEFORE: "ДО", BEYOND: "СВЫШЕ",
    BOILER: "КОТЕЛ", BORATION: "БОРИРОВАНИЕ", BORIC: "БОРНАЯ", BORON: "БОР", BREACH: "РАЗРЫВ", BREAKER: "ВЫКЛЮЧАТЕЛЬ", BRG: "ПОДШ.", BRKR: "ВЫКЛ.", BUDGET: "БЮДЖЕТ",
    BUILDUP: "НАКОПЛ.", BURNERS: "ГОРЕЛКИ", BURNUP: "ВЫГОРАНИЕ", BUSY: "ЗАНЯТО", BUZZER: "ЗВУК", BY: "ОТ", BYPASS: "БАЙПАС", CALC: "РАСЧЕТ", CANNOT: "НЕЛЬЗЯ", CANS: "КАМЕР",
    CASING: "КОРПУС", CAVITATION: "КАВИТАЦИЯ", CHANNEL: "КАНАЛ", CHANNELS: "КАНАЛЫ", CHARGING: "ПОДПИТ.", CHART: "ДИАГРАММА", CHECK: "ОБР.", CIRC: "ЦИРК.", CIRCULATION: "ЦИРКУЛЯЦИЯ",
    CLEAR: "СБРОС", CLOGGED: "ЗАСОРЕН", CLOSE: "ЗАКР", CLOSED: "ЗАКРЫТ", CMD: "ЗАД", COLD: "ХОЛ.", COMB: "ГОРЕН.", COMBUSTION: "ГОРЕНИЕ", COMBUSTOR: "КАМЕРА СГОР.",
    COMPRESSOR: "КОМПРЕССОР", COND: "КОНД.", CONDENSATE: "КОНДЕНСАТ", CONDENSER: "КОНДЕНСАТОР", CONDITION: "СОСТОЯНИЕ", CONDUCTIVITY: "ЭЛЕКТРОПРОВ.", CONNECT: "СТЫКОВКА",
    CONNECTED: "СТЫКОВАНО", CONTAINMENT: "ГЕРМООБЪЕМ", CONTRACTOR: "ПОДРЯДЧИК", CONTROL: "УПРАВЛ.", COOL: "ОХЛАЖД.", COOLANT: "ТЕПЛОНОСИТЕЛЬ", COOLER: "ОХЛАДИТЕЛЬ",
    COOLING: "ОХЛАЖДЕНИЕ", CORE: "АЗ", CORR: "КОРР.", COVER: "КРЫШКА", CTRL: "РЕГ.", DAMAGE: "ПОВРЕЖД.", DATA: "ДАННЫЕ", DEAERATOR: "ДЕАЭРАТОР", DECAY: "ОСТАТ.",
    DELETE: "УДАЛИТЬ", DEM: "ЗАДАН.", DEMAND: "ЗАДАНИЕ", DEPRESSURIZE: "СБРОС ДАВЛ.", DETACH: "РАССТЫКОВКА", DETAIL: "ПОДРОБНО", DEV: "ОТКЛ.", DIESEL: "ДИЗЕЛЬ", DIFF: "ОТН.",
    DILUTION: "РАЗБАВЛЕНИЕ", DISABLED: "ОТКЛЮЧЕНО", DISCH: "НАПОРН.", DISK: "ДИСК", DISPATCH: "ДИСПЕТЧЕР", DMG: "ПОВР.", DONE: "ГОТОВО", DOWN: "ВНИЗ", DRAIN: "ДРЕНАЖ",
    DRAINS: "ДРЕНАЖИ", DRIVE: "ПРИВОД", DRUM: "БАРАБАН", DRYER: "ОСУШИТЕЛЬ", DUMP: "БРУ-К", EFF: "ПОЛЕЗН.", EFFECTIVE: "ЭФФЕКТ.", EFFICIENCY: "КПД", EJECTOR: "ЭЖЕКТОР",
    ELEC: "ЭЛ.", ELEM: "ИМП.", ELEMENT: "ИМПУЛЬС", EMERGENCY: "АВАРИЙН.", EMPTY: "ПУСТО", ENABLED: "ВКЛЮЧЕНО", EQUIPMENT: "ОБОРУДОВАНИЕ", EXCEEDED: "ПРЕВЫШЕН",
    EXCURSION: "РАЗГОН", EXHAUST: "ВЫХЛОП", EXP: "РАСШ.", EXPANSION: "РАСШИРЕНИЕ", EXPLOSION: "ВЗРЫВ", EXPORT: "ЭКСПОРТ", EXTRACT: "ИЗВЛЕЧЬ", FAILED: "ОТКАЗ",
    FAILURE: "ОТКАЗ", FAN: "ВЕНТИЛЯТОР", FAST: "БЫСТРО", FEED: "ПИТАНИЕ", FEEDWATER: "ПИТ. ВОДА", FIELD: "МЕСТН.", FILE: "ФАЙЛ", FILTER: "ФИЛЬТР", FIRST: "СНАЧАЛА",
    FIX: "РЕМОНТ", FIXED: "ИСПРАВЛЕН", FLAME: "ФАКЕЛ", FLOW: "РАСХОД", FLUE: "ДЫМОВ.", FLUX: "ПОТОК", FORCED: "ПРИНУД.", FRACTION: "ДОЛЯ", FREE: "СВОБОДНО", FREEZE: "СТОП-КАДР",
    FREQUENCY: "ЧАСТОТА", FROM: "ОТ", FUEL: "ТОПЛИВО", FULL: "ПОЛН.", FURNACE: "ТОПКА", GAS: "ГАЗ", GEAR: "ВАЛОПОВОРОТ", GEN: "ГЕН.", GENERATOR: "ГЕНЕРАТОР", GLAND: "УПЛОТН.",
    GOV: "РЕГ.", GOVERNOR: "РЕГУЛЯТОР", GR: "ГР.", GRID: "СЕТЬ", GROUP: "ГРУППА", GROUPS: "ГРУППЫ", GUESTS: "ГОСТИ", HEAD: "НАПОР", HEADER: "КОЛЛЕКТОР", HEADERS: "КОЛЛЕКТОРЫ",
    HEAT: "ТЕПЛО", HEATER: "ПОДОГРЕВ.", HEATERS: "ПОДОГРЕВ.", HEATING: "ГРЕЮЩ.", HH: "ВВ", HI: "ВЫС.", HIGH: "ВЫСОК.", HIRE: "ВЫЗВАТЬ", HISTORY: "ИСТОРИЯ", HOLD: "СТОП",
    HOT: "ГОР.", HOTWELL: "КОНДЕНСАТОСБ.", HYDRAULICS: "ГИДРАВЛИКА", HYDRO: "ГЭС", IDLE: "ХОЛ. ХОД", IGNITION: "ЗАЖИГАНИЕ", IMPORT: "ИМПОРТ", IN: "ВХОД", IND: "ПОКАЗ.",
    INDICATION: "ИНДИКАЦИЯ", INHIBITED: "ЗАПРЕТ", INIT: "НАЧ.", INITIAL: "НАЧ.", INJ: "ВПРЫСК", INJECTING: "ВПРЫСК", INJECTION: "РАСХОД", INLET: "ВХОД", INSERT: "ВВОД",
    INSERTION: "ВВОД", INSTRUMENTS: "ПРИБОРЫ", INTAKE: "ВОДОЗАБ.", IS: "", ISOL: "ОТСЕЧКА", KEYS: "КЛЮЧИ", LAMP: "ЛАМПА", LANGUAGE: "ЯЗЫК", LEAK: "ТЕЧЬ", LEFT: "ОСТАЛОСЬ",
    LEG: "НИТКА", LETDOWN: "ПРОДУВКА", LEVEL: "УРОВЕНЬ", LIGHT: "СВЕТ", LIMIT: "ПРЕДЕЛ", LIT: "ГОРИТ", LO: "НИЗ.", LOAD: "НАГРУЗКА", LOADED: "ЗАГРУЖЕНО", LOADING: "ЗАГРУЗКА",
    LOG: "ЖУРНАЛ", LOOP: "ПЕТЛЯ", LOW: "НИЗК.", LOWER: "НИЖН.", LUBE: "СМАЗКА", LVL: "УР.", LWR: "НИЖН.", MACHINE: "МАШИНА", MAIN: "ГЛ.", MAINT: "ОБСЛУЖ.", MAKEUP: "ПОДПИТКА",
    MALFUNCTIONS: "ОТКАЗЫ", MAN: "РУЧ", MANUAL: "РУЧН.", MAP: "КАРТОГРАММА", MARGIN: "ЗАПАС", MASTER: "ГЛАВН.", MAX: "МАКС.", MED: "СРЕДН.", MENU: "МЕНЮ", METAL: "МЕТАЛЛ",
    MIN: "МИН.", MODE: "РЕЖИМ", MODEL: "МОДЕЛЬ", MONITOR: "КОНТРОЛЬ", MOTOR: "ДВИГАТЕЛЬ", MULTI: "СЕТЬ", MYSELF: "СВОИМИ", NEUTRON: "НЕЙТРОН.", NEW: "НОВЫЙ", NO: "НЕТ",
    NOT: "НЕ", NOTCH: "ПОЗИЦИЯ", OFF: "ОТКЛ", OFFLINE: "ОСТАН.", OIL: "МАСЛО", ON: "ВКЛ", OP: "РАБОТА", OPEN: "ОТКР", OPENED: "ОТКРЫТ", OPERATIONAL: "ОПЕРАТИВН.", OR: "ИЛИ",
    OUT: "ВЫХОД", OUTFALL: "СБРОС", OUTLET: "ВЫХОД", OUTPUT: "МОЩНОСТЬ", OVERALL: "ОБЩ.", OVERSPEED: "РАЗГОН", PANEL: "ПУЛЬТ", PEAKING: "ПИКОВ.", PENSTK: "ВОДОВОД",
    PENSTOCK: "ВОДОВОД", PERFORMANCE: "ПОКАЗАТЕЛИ", PERIOD: "ПЕРИОД", PIPE: "ТРУБОПРОВОД", PIPING: "ТРУБОПРОВОДЫ", PLANNED: "ПЛАН", PLANT: "БЛОК", POLISHER: "ФИЛЬТР БОУ",
    POLISHERS: "ФИЛЬТРЫ БОУ", POLISHING: "ОЧИСТКА", POS: "ПОЛОЖ.", POSITION: "ПОЛОЖЕНИЕ", POWER: "МОЩНОСТЬ", POWERHOUSE: "ЗДАНИЕ ГЭС", PRESS: "ДАВЛ.", PRESSURIZER: "КД",
    PROBE: "ЗОНД", PROTECTION: "ЗАЩИТА", PULSATION: "ПУЛЬСАЦИЯ", PUMP: "НАСОС", PUMPED: "ГАЭС", PUMPS: "НАСОСЫ", PURGE: "ПРОД.", RAD: "РАДИАЦ.", RADIATION: "РАДИАЦИЯ",
    RAMP: "НАБОР", RANGE: "ДИАПАЗОН", RATE: "СКОРОСТЬ", RATED: "НОМИНАЛ", REACHED: "ДОСТИГНУТ", REACT: "РЕАКТ.", REACTIVITY: "РЕАКТИВНОСТЬ", REACTOR: "РЕАКТОР", READY: "ГОТОВ",
    RECIRC: "РЕЦИРК.", RECIRCULATION: "РЕЦИРКУЛЯЦИЯ", RECORDER: "САМОПИСЕЦ", RECORDS: "ЗАПИСИ", REFUELED: "ПЕРЕГРУЖЕН", REFUELING: "ПЕРЕГРУЗКА", REG: "РЕГ.", REGEN: "РЕГЕНЕР.",
    REGENERATING: "РЕГЕНЕРАЦИЯ", REGION: "ОБЛАСТЬ", REGULATION: "РЕГУЛИРОВАНИЕ", REHEAT: "ПРОМПЕРЕГРЕВ", REHEATER: "ПРОМПЕРЕГРЕВ.", REJ: "СБРОС", REPAIR: "РЕМОНТ",
    REPAIRING: "В РЕМОНТЕ", REPAIRS: "РЕМОНТЫ", REPLACE: "ЗАМЕНА", REPORTS: "ДОКЛАДЫ", RES: "ВОДОХР.", RESERVOIR: "ВОДОХРАНИЛИЩЕ", RESET: "СБРОС", RESYNC: "СИНХРОН.",
    ROD: "СТЕРЖЕНЬ", RODS: "СТЕРЖНИ", ROLE: "РОЛЬ", ROLL: "ВРАЩЕНИЕ", ROTATING: "ВРАЩАЕТСЯ", ROUGH: "ГРУБО", RUN: "РАБ.", RUNNER: "РАБ. КОЛЕСО", RUNNING: "В РАБОТЕ",
    RUPTURE: "РАЗРЫВ", SAFETY: "БЕЗОПАСН.", SALES: "ПРОДАЖА", SAVE: "СОХРАНИТЬ", SAVED: "СОХРАНЕНО", SCRAM: "АЗ", SEAL: "УПЛОТН.", SELSYN: "СЕЛЬСИН", SEP: "БС",
    SEPARATOR: "БАРАБАН-СЕПАРАТОР", SEPARATORS: "БС", SEQ: "ПОСЛ.", SEQUENCE: "ПОСЛЕДОВАТ.", SET: "ЗАДАН.", SETPOINT: "УСТАВКА", SETTINGS: "НАСТРОЙКИ", SHAFT: "ВАЛ",
    SHARED: "ОБЩ.", SHARING: "ОБЩИЙ", SHOCK: "УДАР", SHORT: "КОРОТКИЙ", SHUT: "ЗАКРЫТ", SHUTDOWN: "ОСТАНОВ", SIM: "МОДЕЛЬ", SINGLE: "ОДИН", SLOW: "МЕДЛЕННО", SOUND: "ЗВУК",
    SPEED: "ОБОРОТЫ", SPENT: "ОТРАБ.", SPRAY: "ВПРЫСК", STACK: "ТРУБА", STAGE: "СТУПЕНЬ", STANDBY: "РЕЗЕРВ", START: "ПУСК", STARTED: "ПУЩЕН", STARTING: "ПУСК",
    STARTUP: "ПУСК", STATE: "СОСТОЯНИЕ", STATUS: "СОСТОЯНИЕ", STBY: "РЕЗЕРВ", STD: "СТД", STEAM: "ПАР", STEP: "ШАГ", STG: "СТ.", STM: "ПАР", STOP: "СТОП", STOPPED: "ОСТАНОВЛЕН",
    STOPPING: "ОСТАНОВ", STOR: "ЗАПАС", STORAGE: "ЗАПАС", STRESS: "НАПРЯЖ.", SUCTION: "ВСАС.", SUPERHEATER: "ПАРОПЕРЕГРЕВ.", SUPPLY: "ИСТОЧНИК", SURGE: "ПОМПАЖ", SYNC: "СИНХР.",
    SYNCHRONIZE: "СИНХРОНИЗ.", SYNCHROSCOPE: "СИНХРОНОСКОП", SYSTEM: "СИСТЕМА", SYSTEMS: "СИСТЕМЫ", TAB: "ВКЛАДКА", TAG: "БИРКА", TAILRACE: "НИЖН. БЬЕФ", TANK: "БАК",
    TARGET: "ЦЕЛЬ", TEMP: "ТЕМП.", TEST: "ПРОВЕРКА", TH: "ТЕПЛ.", THE: "", THERMAL: "ТЕПЛ.", TIME: "ВРЕМЯ", TO: "К", TOO: "СЛИШКОМ", TOTAL: "ВСЕГО", TREND: "ТРЕНД", TRIM: "КОРР.",
    TRIP: "ОТКЛ.", TRIPLE: "ТРОЙН.", TRIPPED: "ОТКЛЮЧЕН", TROUBLE: "НЕИСПРАВН.", TUBE: "ТРУБКА", TUBES: "ТРУБКИ", TURB: "ТУРБ.", TURBINE: "ТУРБИНА", TURNING: "ВАЛОПОВОРОТ",
    TYPE: "ТИП", UNIT: "БЛОК", UNITS: "БЛОКИ", UP: "ВВЕРХ", UPPER: "ВЕРХН.", UPR: "ВЕРХН.", USE: "РАБОТА", VAC: "ВАКУУМ", VACUUM: "ВАКУУМ", VALVE: "КЛАПАН", VALVES: "КЛАПАНЫ",
    VAR: "КОЛЕБ.", VENT: "ВОЗДУШНИК", VIBRATION: "ВИБРАЦИЯ", VLV: "КЛАП.", VOID: "ПАРОСОД.", VOL: "ОБЪЕМ", VOLTAGE: "НАПРЯЖЕНИЕ", WARMING: "ПРОГРЕВ", WATER: "ВОДА",
    WATERWALL: "ЭКРАНЫ", WATERWAY: "ВОДОВОД", WHILE: "ПОКА", WHOLE: "ВЕСЬ", WITHDRAW: "ИЗВЛЕЧЬ", WITHDRAWN: "ИЗВЛЕЧЕН", XENON: "КСЕНОН", ZERO: "НОЛЬ", ZONE: "ЗОНА", DAM: "ПЛОТИНА", ECONOMIZER: "ЭКОНОМАЙЗЕР", IDX: "ИНД.",
    HP: "ЦВД", IP: "ЦСД", LP: "ЦНД", ID: "ДС", FD: "ДВ", CV: "РК", DS: "БС", CPS: "СУЗ", MCP: "ГЦН", ECCS: "САОР", TG: "ТГ", GT: "ГТ", SG: "ПГ", RCP: "ГЦН", TB: "ТУРБ.",
    ORM: "ОЗР", MSIV: "БЗОК", MSV: "СК", DG: "ДГ", RGK: "РГК", JP: "СН", XE: "XE"
  };
  // 核計装タブ・引抜阻止(2026-12-08 第2段階)。АКНП = аппаратура контроля нейтронного потока。警報の札の番号(ROD_BLOCK など)も
  Object.assign(PH, {
    "NUCLEAR INSTR": "АКНП", "SOURCE RANGE": "ПУСК. ДИАП.", "INTERMEDIATE RANGE": "ПРОМ. ДИАП.", "POWER RANGE": "ЭНЕРГ. ДИАП.",
    "ROD BLOCK": "ЗАПР. ИЗВЛ.", "COUNT TIME": "ВРЕМЯ СЧЁТА", "COUNT AUDIO": "ЗВУК СЧЁТА", "DIVIDER": "ДЕЛИТЕЛЬ", "DETECTOR": "ДЕТЕКТОР", "OVER": "ЗАШК.", "PERIOD SHORT": "ПЕР. МАЛ", "FLOW LOW": "РАСХ. НИЗК.", "SUR HIGH": "СКОР. ВЫС.",
    "FLUX HIGH": "ПОТОК ВЫС.", "DET FAULT": "ДЕТ. НЕИСП.", "DET FAIL": "ДЕТ. ОТКАЗ", "DET DEV": "ДЕТ. ОТКЛ.", "RANGE IN USE": "ДИАП. В РАБОТЕ",
    "MAIN CIRC FLOW": "РАСХОД КМПЦ", "SR-A SUR": "SR-A СК. ПУСКА", "SR-B SUR": "SR-B СК. ПУСКА",
    "ROD_BLOCK": "ЗАПРЕТ_ИЗВЛ", "SUR_HIGH": "СК_ПУСКА_ВЫС", "PERIOD_SHORT": "ПЕРИОД_МАЛ", "FLUX_HIGH": "ПОТОК_ВЫС", "DET_FAIL": "ДЕТ_ОТКАЗ", "DET_DEV": "ДЕТ_ОТКЛ",
    // 物理起動・1/M(第3段階)。ECP は略号のまま
    "PHYS STARTUP": "ФИЗ. ПУСК", "REF": "БАЗА", "MONITOR": "КОНТРОЛЬ", "HOLD PT": "ПАУЗА", "ECP DEV": "ОТКЛ. ECP",
    "AUTO PERMIT": "АР РАЗР.", "ECP REF": "ECP БАЗА", "ECP NOW": "ECP ТЕКУЩ.", "1/M PRED. CRIT": "1/M ПРОГНОЗ", "DN 0.5": "МЕН 0.5", "UP 0.5": "БОЛ 0.5", "DN 5": "МЕН 5", "UP 5": "БОЛ 5", "CORE / NUC INST": "АЗ / АКНП", "FEED / TURBINE": "ПИТ. ВОДА / ТУРБ.", "CHANNEL POWER": "МОЩН. КАНАЛА", "REACTIVITY LEFT": "ЗАПАС РЕАКТ.", "POWER PEAKING": "НЕРАВН. Kr", "BURNUP REACT": "РЕАКТ. ВЫГОР.", "MAKEUP V POS": "КЛ. ПОДПИТКИ", "LEVEL V POS": "КЛ. УРОВНЯ", "HEATING V POS": "КЛ. ПАРА", "HOLD STABLE": "ВЫДЕРЖ. СТАБ.",
    // 局所出力(ЛАР = локальный автоматический регулятор)
    "LOCAL FLUX": "ЛОК. ПОТОК", "LOCAL NEUTRON FLUX": "ЛОКАЛЬНЫЙ ПОТОК", "LOCAL AUTO CONTROL": "ЛАР", "LOCAL AUTO": "ЛАР", "ACTIVE": "РАБ.", "LIMIT": "ПРЕДЕЛ",
    "LOCAL HIGH": "ЛОК. ВЫС.", "RADIAL TILT": "РАД. ПЕРЕКОС", "AXIAL OFFSET": "АКС. ОФСЕТ", "LOCAL MAX": "ЛОК. МАКС.", "LOCAL ROD POS": "ПОЛОЖ. ЛАР", "LOCAL ROD I": "ЛАР I", "LOCAL ROD II": "ЛАР II",
    "LOCAL ROD III": "ЛАР III", "LOCAL ROD IV": "ЛАР IV", "UPPER": "ВЕРХ", "LOWER": "НИЗ", "XE UPPER": "XE ВЕРХ", "XE LOWER": "XE НИЗ", "LOCAL_HIGH": "ЛОК_ВЫС",
    "SEP LEVEL": "УРОВ. БС", "FEED DEAER": "ПИТ. ДЕАЭР.", "COND TROUBLE": "КОНД. НЕИСПР.", "WATER QUALITY": "ХИМ. ВОДА", "STM LINE": "ПАРО- ПРОВОД", "TURB TROUBLE": "ТУРБ. НЕИСПР.", "GEN EXCIT": "ГЕН. ВОЗБ.", "ECCS ACT": "САОР РАБОТА", "RAD HIGH": "РАДИАЦ. ВЫС.", "GRAPH GAS": "ГРАФИТ ГАЗ", "EXH HEPA": "ВЫТЯЖ. HEPA", "FUEL MONITOR": "ТОПЛ. КОНТР.", "VALVE FAULT": "АРМАТ. ОТКАЗ", "EQUIP FAULT": "ОБОРУД. ОТКАЗ",
    "IN V": "ВХОД", "OUT V": "НАПОР", "DA VENT V": "ВОЗДУШН. ДА", "DEAER VENT V": "ВОЗДУШН. ДА", "FEED PIPE VENT V": "ВОЗДУШН. ПИТ.",
    "PUMP VIBR": "ВИБР. ГЦН", "STN PWR LOSS": "ОБЕСТ. СН", "STATION PWR": "ПИТ. СН", "LIVE": "ПОД НАПР.", "DEAD": "НЕТ НАПР.", "GRID": "СЕТЬ", "CORE INLET": "ВХОД АЗ", "MCP VIBRATION HIGH": "ВИБРАЦИЯ ГЦН ВЫСОКАЯ", "LOSS OF ALL AC": "ПОЛНОЕ ОБЕСТОЧИВАНИЕ", "STATION POWER RESTORED": "ПИТАНИЕ СН ВОССТАНОВЛЕНО", "NO STATION POWER": "НЕТ ПИТАНИЯ СН", "COOLANT / STEAM PIPING": "ТРУБОПРОВОДЫ КМПЦ / ПАРА", "ROD DRIVE": "ПРИВОД СУЗ", "LEAKING": "ТЕЧЬ", "JAMMED": "ЗАКЛИНЕН",
    "ECP_DEV": "ECP_ОТКЛ"
  });
  /* 記録・保守タブの現場報告の欄(2026-12-11。英語が混じって欄の外まで続いていた。欄に入る長さに) */
  Object.assign(PH, {
    "SHIFT:": "СМЕНА:", "RESTORED": "ВОССТАНОВЛЕНО",
    /* 配管操作タブ(案B+C 2026-12-23) */
    "LOOP 1 CIRCULATION": "КМПЦ ПЕТЛЯ 1", "CORE / SEPARATORS": "АЗ / БС 1–4", "LOOP 2 CIRCULATION": "КМПЦ ПЕТЛЯ 2",
    "MAIN STEAM / BYPASS": "ОСТР. ПАР / БРУ", "TURBINE / GEN": "ТУРБИНА / ГЕН.", "CONDENSER / CW": "КОНДЕНС. / ЦВ",
    "COND / POL / MAKEUP": "КОНД. / БОУ / ПОДП.", "FEED PUMPS FWP 1-5": "ПЭН 1–5",
    "EMERG POWER / TANK": "АВАР. ПИТ. / БАК", "ECCS INJECTION": "ВПРЫСК САОР", "EMERG BUS": "АВАР. ШИНА",
    "CORE OUT": "ВЫХ. АЗ", "CST STORAGE": "ЗАПАС КОНД.",
    "CIRC RECORDER": "РЕГ. КМПЦ", "TURB RECORDER": "РЕГ. ТУРБ.", "ECCS / SDC REC": "РЕГ. САОР / РАСХ.",
    "ECCS / SDC": "САОР / РАСХ.", "VALVES / COND": "КЛАП. / УСЛОВ.",
    "SUCT OPEN": "ВСАС ОТКР", "DISCH SHUT": "НАП. ЗАКР", "PRESS LOW": "ДАВЛ. НИЗ.",
    "ECCS RUN": "САОР РАБ.", "SDC RUN": "РАСХ. РАБ.", "DG READY": "ДГ ГОТОВ", "SDC FLOW": "РАСХ. ОХЛ.",
    "SDC 1": "ОХЛ. 1", "SDC 2": "ОХЛ. 2",
    "COND / SAFE": "КОНД. / БЕЗ.", "RECIRC / RCIC": "РЕЦ. / RCIC", "STEAM / CW": "ПАР / ЦВ", "FEED / BOILER": "ПИТ. / КОТЕЛ",
    "INSTR AIR": "ВОЗДУХ КИП", "FUEL / GT": "ТОПЛ. / ГТ", "HRSG / CW": "КУ / ЦВ",
    "MS INST": "ПРИБ. ПАР", "MS REC": "РЕГ. ПАР", "MFW INST": "ПРИБ. ПВ", "MFW REC": "РЕГ. ПВ",
    "AFW INST": "ПРИБ. АПВ", "AFW REC": "РЕГ. АПВ", "FW INST": "ПРИБ. ПВ", "FW REC": "РЕГ. ПВ",
    "PZR / CVCS INST": "КД / CVCS", "PZR / CVCS REC": "РЕГ. КД", "AUX / SAFE REC": "РЕГ. БЕЗ.",
    "VALVE / ISOL": "КЛАП. / ОТС.", "VALVE / FEED": "КЛАП. / ПВ", "VALVES / CTRL": "КЛАП. / РЕГ.",
    "VALVES / AUX": "КЛАП. / ВСПОМ.", "VALVES / IGN": "КЛАП. / ЗАЖ.", "MSIV / SRV COND": "БЗОК / ПК",
    "CORE / RCIC REC": "РЕГ. АЗ / RCIC", "MS / COND INST": "ПАР / КОНД.", "MS / COND REC": "РЕГ. ПАР",
    "FW / DRUM INST": "ПВ / БАР.", "FW / DRUM REC": "РЕГ. ПВ", "GT FUEL / INST": "ТОПЛ. ГТ", "FUEL / EXH REC": "РЕГ. ГТ",
    "HRSG / COND INST": "КУ / КОНД.", "HRSG / COND REC": "РЕГ. КУ", "WATERWAY INST": "ВОДОВОД", "WATERWAY REC": "РЕГ. ВОД.", "INLET V / COND": "ЗАТВ. / УСЛ.",
    "HOTWELL LVL SET": "УР. КОНД. ЗАД.", "DRAIN LVL SET": "УР. ДРЕН. ЗАД.", "DA LVL SET": "УР. ДЕАЭР. ЗАД.", "DA PRESS SET": "Р ДЕАЭР. ЗАД.", "HEATING STM V": "ГРЕЮЩ. ПАР",
    "CONDENSER VACUUM": "ВАК. КОНД.", "OVERFLOW V": "ПЕРЕЛИВ",
    /* 配管操作タブ 全6号機 露語完全化(2026-12-23 詳細チェック修正) */
    "CIRC INST": "ПРИБ. КМПЦ", "STEAM / TURB INST": "ПАР / ТУРБ.", "COND / FEED INST": "КОНД. / ПИТ.", "ECCS / SDC INST": "САОР / РАСХ.",
    "STEAM GEN": "ГЕН. ПАРА", "TURB STEAM": "ПАР ТУРБ.", "STEAM / TURB MON": "КОНТР. ПАРА / ТУРБ.", "STEAM TEMP": "Т ПАРА", "GEN VOLT": "U ГЕН.", "DUMP SET": "Р ЗАД. БРУ", "LVL SET": "УР. ЗАД.",
    "FEED PUMPS ПЭН 1-5": "ПЭН 1–5", "DA SETPOINTS": "УСТАВКИ ДЕАЭР.", "DA LEVEL": "УР. ДЕАЭР.", "DA PRESS": "Р ДЕАЭР.", "DA TEMP": "Т ДЕАЭР.",
    "DUMP V": "БРУ-К", "VENT V": "ВОЗДУШН.", "LEVEL V": "КЛ. УРОВНЯ", "MAKEUP V": "ПОДПИТКА", "FEED ISOL V": "ОТСЕЧ. ПИТ.", "TO ATMOS": "В АТМ.", "TO ATM": "В АТМ.", "ATMOS": "АТМ.",
    "ECCS INTERLOCK COND": "УСЛОВИЯ ПУСКА САОР", "ECCS-1 SUCT": "САОР-1 ВСАС", "ECCS-2 SUCT": "САОР-2 ВСАС", "ECCS-1 DISCH": "САОР-1 НАП.", "ECCS-2 DISCH": "САОР-2 НАП.", "HX": "ТЕПЛООБМ.",
    "BYP FLOW": "РАСХ. БРУ", "BYP OPEN": "БАЙП. ОТКР", "BYPASS OPEN": "БАЙП. ОТКР", "HEAT INPUT": "ПОДВ. ТЕПЛА", "STM BYPASS": "БАЙПАС ПАРА", "HP BYPASS V": "БРОУ ЦВД",
    "CONDSR": "КОНДЕНС.", "DEAER": "ДЕАЭРАТОР", "MN STM": "ОСТР. ПАР", "INSTRUMENT": "ПРИБОРЫ", "CIRC W": "ЦИРК. ВОДА", "CIRC W TEMP": "Т ЦИРК.", "CIRC WATER CW": "ЦИРК. ВОДА CW",
    "DISCH V": "КЛ. НАП.", "SUCTION V": "КЛ. ВСАС.", "OUTLET V": "КЛ.ВЫХ.", "ISOL V": "ОТСЕЧ. КЛ.", "ROOT V": "ГЛ. ЗАДВ.", "RELIEF V": "ПК", "FEED V": "КЛ. ПВ", "FEED ROOT V": "ГПЗ ПВ", "STOP VLV": "СК", "GOV V": "РК", "SPRAY V": "КЛ. ВПР.", "VAC BRKR": "СРЫВ ВАК.",
    "TO TURBINE": "К ТУРБИНЕ", "TO CONDENSER": "В КОНДЕНС.", "TO DEAERATOR": "В ДЕАЭРАТОР", "TO REHEATER": "В П/П", "TO HRSG": "В КУ", "TO SI / CVS": "К SI / CVS",
    "FROM COND": "ОТ КОНД.", "FROM MAIN STM": "ОТ ОСТР. ПАРА", "FROM MS HEADER": "ОТ КОЛЛ. ПАРА",
    "FW TEMP": "Т ПИТ. ВОДЫ", "MS PRESS": "Р ОСТР. ПАРА", "MS TEMP": "Т ОСТР. ПАРА", "RH TEMP": "Т ПРОМПЕРЕГР.", "COND PRESS": "Р КОНДЕНС.", "AVG TEMP": "Т СРЕДН.", "DRUM PRESS": "Р БАРАБАНА", "DRUM LEVEL": "УР. БАРАБАНА", "HP PRESS": "Р ПАРА ВД", "HP DRUM LVL": "УР. БАР. ВД", "ST CASING": "КОРПУС ПТ",
    "HP TURBINE": "ЦВД", "HP HEATER": "ПВД", "HP HTR / FCV": "ПВД / РПК", "HP HTR / FEED V": "ПВД / КЛ. ПВ", "STEAM TURBINE": "ПАР. ТУРБИНА", "GAS TURBINE": "ГАЗ. ТУРБИНА",
    "TURB DRIVEN": "ТУРБОПРИВ.", "TURB 100%": "ТУРБ. 100%", "MOTOR 50%": "ЭЛЕКТР. 50%", "MOTOR (STBY)": "ЭЛЕКТР. (РЕЗ.)",
    "TG RUN": "ТГ РАБ.", "VAC OK": "ВАК. НОРМ.", "LVL OK": "УР. НОРМ.", "PRESS OK": "Р НОРМ.", "CW FLOW": "ЦВ РАСХ.", "OUT OPEN": "ВЫХ. ОТКР", "BLK OPEN": "ОТСЕЧ ОТКР",
    "MAIN FEED": "ПИТ. ВОДА", "AUX FEED": "АВАР. ПИТ.", "PZR / CVCS": "КД / CVCS", "COND / AUX / SAFETY": "КОНД. / БЕЗ.", "AUX / SAFETY": "ВСПОМ. / БЕЗ.",
    "STEAM GEN SG 1-4": "ПАРОГЕНЕРАТОРЫ ПГ 1–4", "CV PENET / MSIV": "ПРОХОДКИ / БЗОК", "TURB/COND": "ТУРБ. / КОНД.", "CONTAINMENT CV-1": "ГЕРМООБОЛОЧКА CV-1",
    "DA / MFP 1-2": "ДЕАЭРАТОР / ПЭН 1–2", "CV PENET / SG FEED": "ПРОХОДКИ / ПИТ. ПГ", "MFIV": "ГПЗ ПВ", "COND TANK": "БАК КОНД.", "CST": "БАК КОНД.",
    "WATER / CST": "ВОДА / CST", "AFW PUMP ROOM": "НАСОСНАЯ АПВ", "AUX BLDG AFW": "ВСПОМ. ЗДАНИЕ АПВ", "AUTO START COND": "УСЛОВИЯ АВТОПУСКА", "SG AVG LVL": "УР. ПГ СРЕДН.", "SUCT HDR": "КОЛЛ. ВСАС.", "DISCH HDR": "КОЛЛ. НАП.", "DISCH HDR FLOW": "РАСХ. НАП. КОЛЛ.", "STEAM INLET V": "КЛ. ПАРА",
    "RCS / PRESSURIZER": "1-Й КОНТУР / КД", "PZR RELIEF / PRT": "СБРОС КД / БАРБОТЕР", "CVCS SYSTEM": "СИСТЕМА CVCS", "RCS COLD LEG": "ХОЛ.НИТКА", "RCS HOT LEG": "ГОР. НИТКА", "RCS PRESS": "Р 1-ГО КОНТ.", "ROUGH 235–390": "НЕРЕК. 235–390", "RCS PRESS MPa": "Р 1К МПа", "PZR LEVEL": "УР. КД", "RELIEF TANK": "БАРБОТЕР", "REGEN HX": "РЕГЕН. ТО", "CHARGING PUMP": "НАСОС ПОДПИТ.", "CHARGING V": "КЛ. ПОДПИТ.", "LETDOWN V": "КЛ. ПРОДУВКИ", "VCT": "БАК VCT",
    "CONDENSER / CP": "КОНДЕНСАТОР / КЭН", "CW / MSR / SGBD": "ЦВ / СПП / ПРОДУВКА", "SI / ACC / CCW": "САОЗ / ГЕ / CCW", "CST MAKEUP": "ПОДП. CST", "MSR HTG STEAM V": "КЛ. ПАРА СПП", "SG BLOWDOWN V": "КЛ. ПРОД. ПГ", "CV SUMP": "ПРИЯМОК ГО", "RWST LEVEL": "УР. RWST", "RWST SUCTION V": "КЛ. ВСАС. RWST", "SUMP RECIRC V": "КЛ. РЕЦ. ПРИЯМКА", "ACC PRESS": "Р ГЕ", "ACC ISOL V": "ОТСЕЧ. ГЕ", "CCW TEMP": "Т CCW", "CCW ISOL V": "ОТСЕЧ. CCW", "SW VALVE": "КЛ. МОРСК. В.",
    "SG PRESS": "Р ПГ", "SG LVL": "УР. ПГ", "SG LVL LO": "УР. ПГ НИЗК.", "SG-1 OUT V": "ПГ-1 ВЫХ.", "SG-2 OUT V": "ПГ-2 ВЫХ.", "SG-3 OUT V": "ПГ-3 ВЫХ.", "SG-4 OUT V": "ПГ-4 ВЫХ.", "PORV BLK 1": "ОТСЕЧ. ПК-1", "PORV BLK 2": "ОТСЕЧ. ПК-2",
    "MSIV OPEN": "БЗОК ОТКР", "ARV AUTO": "БРУ-А АВТ", "P-14 ISOL": "P-14 ОТС.", "FIV OPEN": "ПЗ ОТКР", "MFP RUN": "ПЭН РАБ.", "CST OK": "CST НОРМ.", "MFW LOST": "ПОТ. ПВ", "TD V OPEN": "КЛ. ТПН", "AFW RUN": "АПВ РАБ.", "PORV SHUT": "ПК КД ЗАКР", "LTD OPEN": "ПРОД. ОТКР", "CHG OPEN": "ПОДП. ОТКР", "HTR ON": "ТЭН ВКЛ", "SPRAY ON": "ВПР. ВКЛ", "RWST OK": "RWST ОК", "ACC RDY": "ГЕ ГОТОВ", "CCW OPEN": "CCW ОТКР", "SW OPEN": "SW ОТКР", "MSR ON": "СПП ВКЛ",
    "RPV / CONTAINMENT": "РЕАКТОР / ГЕРМОЗОНА", "MSIV ISOLATION": "БЗОК", "TURB / BYP / COND": "ТУРБ. / БРУ / КОНД.", "CONTAINMENT PCV": "ГЕРМОЗОНА PCV", "RPV": "РЕАКТОР", "REACTOR VESSEL RPV": "КОРПУС РЕАКТОРА RPV", "RX PRESS": "Р РЕАКТ.", "RX LEVEL": "УР. РЕАКТ.", "INBOARD": "ВНУТР.", "OUTBOARD": "НАРУЖН.", "SRV": "ПК",
    "COND / FWP A-C": "КОНД. / ПЭН A–C", "PCV PENET / RPV": "ПРОХОДКИ / РЕАКТОР", "TRAIN A": "ЛИНИЯ A", "TRAIN B": "ЛИНИЯ B", "LINE A OUT": "ЛИН. A ВЫХ.", "LINE B OUT": "ЛИН. B ВЫХ.", "FWP-A DISCH": "ПЭН-A НАП.", "FWP-B DISCH": "ПЭН-B НАП.",
    "RECIRC / RPV": "РЕЦИРК. / РЕАКТОР", "RECIRC B / PCV PENET": "РЕЦИРК. B / ПРОХОДКИ", "RECIRC LOOP A/B": "ПЕТЛИ РЕЦИРК. A/B", "RCIC COOLING": "СИСТЕМА ОХЛ. RCIC", "CORE FLOW": "РАСХ. АЗ", "JET PUMP": "СТРУЙН. НАС.", "RECIRC PUMP": "НАС. РЕЦИРК.", "LOOP A": "ПЕТЛЯ A", "LOOP B": "ПЕТЛЯ B", "SUPP POOL": "БАРБОТЕР", "RCIC FLOW": "РАСХ. RCIC", "LOOP A SUCT": "ПЕТ. A ВСАС", "LOOP A DISCH": "ПЕТ. A НАП.", "LOOP B SUCT": "ПЕТ. B ВСАС", "LOOP B DISCH": "ПЕТ. B НАП.",
    "MSIV-1 IN": "БЗОК-1 ВН.", "MSIV-1 OUT": "БЗОК-1 НАР.", "MSIV-3 IN": "БЗОК-3 ВН.", "MSIV-4 IN": "БЗОК-4 ВН.", "MSIV-2 IN": "БЗОК-2 ВН.", "MSIV-3 OUT": "БЗОК-3 НАР.", "MSIV-4 OUT": "БЗОК-4 НАР.", "MSIV-2 OUT": "БЗОК-2 НАР.",
    "INB OPEN": "ВНУТ. ОТКР", "OUTB OPEN": "НАР. ОТКР", "SRV SHUT": "ПК ЗАКР", "FWP RUN": "ПЭН РАБ.", "RCIC RDY": "RCIC ГОТ.", "RCIC RUN": "RCIC РАБ.", "LVL LO L2": "УР. Н L2", "STM P OK": "Р ПАРА ОК",
    "STEAM / TURB / CW": "ПАР / ТУРБ. / ЦВ", "DRUM / SUPERHEATER": "БАРАБАН / ПЕРЕГРЕВ.", "TURB / GEN / COND": "ТУРБ. / ГЕН. / КОНД.", "BOILER / RH MON": "КОНТР. КОТЛА / ПП", "MAIN STEAM V": "ГПЗ", "STOP V A": "ГПЗ A", "STOP V B": "ГПЗ B",
    "DA / BFP A-C": "ДЕАЭРАТОР / ПЭН A–C", "ECO / STEAM DRUM": "ЭКОНОМАЙЗЕР / БАРАБАН", "BFP-A DISCH": "ПЭН-A НАП.", "BFP-B DISCH": "ПЭН-B НАП.", "BFP-C DISCH": "ПЭН-C НАП.", "CW-1 DISCH": "ЦВ-1 НАП.", "CW-2 DISCH": "ЦВ-2 НАП.",
    "STOP OPEN": "ГПЗ ОТКР", "ERV SHUT": "ПК ЗАКР", "BFP RUN": "ПЭН РАБ.",
    "FUEL GAS / GT": "ТОПЛ. ГАЗ / ГТ", "FUEL GAS SUPPLY": "ПОДАЧА ТОПЛ. ГАЗА", "LNG FUEL SUPPLY": "ПОДАЧА ГАЗА СПГ", "GAS SUPPLY": "ПОДАЧА ГАЗА", "FUEL GAS ISOL V": "ОТСЕЧ. КЛ. ГАЗА", "FUEL STOP V": "СТОП. КЛ. ГАЗА", "FUEL CV": "РЕГ. КЛ. ГАЗА", "STRAINER": "ФИЛЬТР", "FUEL FLOW": "РАСХ. ГАЗА", "FLOW LIMIT": "ПРЕД. РАСХ.", "FUEL LIMIT": "ПРЕД. ТОПЛ.",
    "GAS TURBINE GT-101": "ГАЗ. ТУРБИНА GT-101", "C-101 15-STG": "C-101 15 СТ.", "CC-101 22-CAN": "CC-101 22 КАМ.", "GT-101 4-STG": "GT-101 4 СТ.", "INLET AIR": "ВОЗДУХ", "INLET FILTER": "ВХ. ФИЛЬТР", "INLET TEMP": "Т ВОЗДУХА", "INLET DP": "ΔP ФИЛЬТРА", "IGV POS": "ВНА", "COMP DISCH": "ВЫХ. КОМПР.", "TIT INLET": "Т ПЕРЕД ГТ", "SHAFT 3000 rpm": "ВАЛ 3000 rpm",
    "EXHAUST / HRSG IN": "ВЫХЛОП / ВХОД КУ", "FLUE GAS": "ДЫМ. ГАЗЫ", "GAS TEMP": "Т ГАЗОВ", "EXH FLOW": "РАСХ. ГАЗОВ", "GT PERF / MON": "КОНТР. ГТ", "PLANT EFF": "КПД БЛОКА", "TOTAL PWR": "ОБЩ. МОЩН.",
    "HRSG / COND / CW": "КУ / КОНД. / ЦВ", "HRSG STEAM": "ПАР КУ", "HRSG BOILER": "КОТЕЛ-УТИЛИЗАТОР", "HRSG": "КУ", "3P STEAM / ST": "ПАР ВД/СД/НД / ПТ", "HRSG / ST MON": "КОНТР. КУ / ПТ", "HP STEAM": "ПАР ВД", "IP STEAM": "ПАР СД", "LP STEAM": "ПАР НД", "STEAM STOP V": "СК ПАРА", "HP STOP V": "СК ВД", "IP STOP V": "СК СД", "LP STOP V": "СК НД",
    "ISOL OPEN": "ОТСЕЧ ОТКР", "PURGE OK": "ПРОД. ОК", "FLAME ON": "ФАКЕЛ ВКЛ", "IGN PERM": "РОЗЖ. РАЗР", "EXH HI T": "Т ВЫХ. ВЫС", "HP V OPEN": "ВД ОТКР", "IP V OPEN": "СД ОТКР", "LP V OPEN": "НД ОТКР", "ST RUN": "ПТ РАБ.",
    "UPPER RES / PENSTOCKS": "ВБ / ВОДОВОДЫ 1–3", "INLET V / UNITS 1-6": "ЗАТВОРЫ / АГРЕГАТЫ 1–6", "DRAFT GATES / LOWER": "ЩИТЫ НБ / НБ",
    "UPPER LEVEL": "УР. ВБ", "NET HEAD": "НАПОР", "TOTAL FLOW": "ОБЩ. РАСХ.", "PENSTOCK 1": "ВОДОВОД 1", "PENSTOCK 2": "ВОДОВОД 2", "PENSTOCK 3": "ВОДОВОД 3", "INLET V": "ЗАТВОР", "PUMP-TURBINE": "НАСОС-ТУРБИНА", "DRAFT GATE": "ЩИТ НБ",
    "UNIT 1 IV": "АГР. 1 ЗАТВ.", "UNIT 2 IV": "АГР. 2 ЗАТВ.", "UNIT 3 IV": "АГР. 3 ЗАТВ.", "UNIT 4 IV": "АГР. 4 ЗАТВ.", "UNIT 5 IV": "АГР. 5 ЗАТВ.", "UNIT 6 IV": "АГР. 6 ЗАТВ.",
    "GEN MODE": "ГЕН. РЕЖ.", "PUMP MODE": "НАС. РЕЖ.", "IV OPEN": "ЗАТВ. ОТКР", "GATE OPEN": "ЩИТ ОТКР", "SURGE WARN": "ГИДРОУД.",
    "TO SG": "К ПГ", "FROM COLD LEG": "ОТ ХОЛ. НИТКИ", "TO COLD LEG": "К ХОЛ. НИТКЕ", "IP/LP": "ЦСД/ЦНД",
    "DRAIN V": "ДРЕНАЖ", "MIN FLOW V": "РЕЦИРК. ПЭН", "WARMUP BYP": "БАЙП. ПРОГР.",
    "FUEL VENT V": "СБРОС ГАЗА", "FUEL VENT V (DBB)": "СБРОС ГАЗА (DBB)",
    "VALVE CTRL / COND": "КЛАП. / УСЛОВ.", "SYSTEM INST": "ПРИБ. СИСТ.", "SYSTEM REC": "РЕГ. СИСТ.",
    "PERMIT": "РАЗРЕШЕНО", "FAULT: VALVE STUCK": "ОТКАЗ: ЗАКЛИНИВ.",
    "MS DRAIN V": "ДРЕНАЖ ПАРА", "MS WARMUP BYP": "БАЙПАС ПРОГР.", "MS LINE DRAIN V": "ДРЕНАЖ ПАРОПР.",
    "FW MIN FLOW V": "РЕЦИРК. ПЭН", "BFP MIN FLOW V": "РЕЦИРК. ПЭН", "MFP-1 MIN FLOW V": "РЕЦИРК. ПЭН-1", "MFP-2 MIN FLOW V": "РЕЦИРК. ПЭН-2",
    "HP WARMUP BYP": "БАЙПАС ВД", "PORV-1 BLOCK V": "ОТСЕЧ. ПК-1", "PORV-2 BLOCK V": "ОТСЕЧ. ПК-2",
    "PORV-1 RELIEF V": "ПК КД-1", "PORV-2 RELIEF V": "ПК КД-2",
    "RCIC INJ V": "ВПРЫСК RCIC", "RCIC STM IN V": "ПАР НА RCIC", "TDAFP STM IN V": "ПАР НА ТПН",
    "LINE A OUT V": "ЛИН. A ВЫХ.", "LINE B OUT V": "ЛИН. B ВЫХ.",
    "ERV-1 RELIEF": "ИПУ ERV-1", "ERV-2 RELIEF": "ИПУ ERV-2",
    "BFP-A SUCT V": "ПЭН-A ВСАС", "BFP-A DISCH V": "ПЭН-A НАП.", "BFP-B SUCT V": "ПЭН-B ВСАС", "BFP-B DISCH V": "ПЭН-B НАП.",
    "BFP-C SUCT V": "ПЭН-C ВСАС", "BFP-C DISCH V": "ПЭН-C НАП.",
    "MFP-1 SUCT V": "ПЭН-1 ВСАС", "MFP-1 DISCH V": "ПЭН-1 НАП.", "MFP-2 SUCT V": "ПЭН-2 ВСАС", "MFP-2 DISCH V": "ПЭН-2 НАП.",
    "CW-1 DISCH V": "ЦН-1 НАП.", "CW-2 DISCH V": "ЦН-2 НАП.", "TO DA": "В ДЕАЭРАТОР",
    "P-1 SUCT": "ГЦН-1 ВСАС", "P-1 DISCH": "ГЦН-1 НАП.", "P-5 SUCT": "ГЦН-5 ВСАС", "P-5 DISCH": "ГЦН-5 НАП."
  });
  Object.assign(W, { EMERG: "АВАР.", SUCT: "ВСАС.", REC: "РЕГ.", INST: "ПРИБ.", OK: "НОРМ.", RDY: "ГОТОВ", PENET: "ПРОХ." });
  // 2・3・8・9・10号機の副盤とタブ (2026-12-25)。字ぜんぶが同じ時だけ使う
  var EX2 = {
    // マルチのロールの知らせ(js/i18n-en-mp.js の終わり)
    "SHIFT SUPERVISOR": "НАЧ. СМЕНЫ", "NO ACCESS: SHIFT SUPERVISOR": "НЕТ ДОСТУПА: НАЧ. СМЕНЫ", "NEW ROLE: SHIFT SUPERVISOR": "НОВАЯ РОЛЬ: НАЧ. СМЕНЫ",
    "REACTOR OPERATOR": "ОПЕРАТОР РЕАКТОРА", "NO ACCESS: REACTOR OPERATOR": "НЕТ ДОСТУПА: ОПЕРАТОР РЕАКТОРА", "NEW ROLE: REACTOR OPERATOR": "НОВАЯ РОЛЬ: ОПЕРАТОР РЕАКТОРА",
    "TURBINE OPERATOR": "ОПЕРАТОР ТУРБИНЫ", "NO ACCESS: TURBINE OPERATOR": "НЕТ ДОСТУПА: ОПЕРАТОР ТУРБИНЫ", "NEW ROLE: TURBINE OPERATOR": "НОВАЯ РОЛЬ: ОПЕРАТОР ТУРБИНЫ",
    "INSTRUCTOR": "ИНСТРУКТОР", "NO ACCESS: INSTRUCTOR": "НЕТ ДОСТУПА: ИНСТРУКТОР", "NEW ROLE: INSTRUCTOR": "НОВАЯ РОЛЬ: ИНСТРУКТОР",
    "OBSERVER": "НАБЛЮДАТЕЛЬ", "NO ACCESS: OBSERVER": "НЕТ ДОСТУПА: НАБЛЮДАТЕЛЬ", "NEW ROLE: OBSERVER": "НОВАЯ РОЛЬ: НАБЛЮДАТЕЛЬ",
    "BOILER OPERATOR": "ОПЕРАТОР КОТЛА", "NO ACCESS: BOILER OPERATOR": "НЕТ ДОСТУПА: ОПЕРАТОР КОТЛА", "NEW ROLE: BOILER OPERATOR": "НОВАЯ РОЛЬ: ОПЕРАТОР КОТЛА",
    "GT OPERATOR": "ОПЕРАТОР ГТ", "NO ACCESS: GT OPERATOR": "НЕТ ДОСТУПА: ОПЕРАТОР ГТ", "NEW ROLE: GT OPERATOR": "НОВАЯ РОЛЬ: ОПЕРАТОР ГТ",
    "ST / HRSG OPERATOR": "ОПЕРАТОР ПТ / КУ", "NO ACCESS: ST / HRSG OPERATOR": "НЕТ ДОСТУПА: ОПЕРАТОР ПТ / КУ", "NEW ROLE: ST / HRSG OPERATOR": "НОВАЯ РОЛЬ: ОПЕРАТОР ПТ / КУ",
    "GRID OPERATOR": "ОПЕРАТОР СЕТИ", "NO ACCESS: GRID OPERATOR": "НЕТ ДОСТУПА: ОПЕРАТОР СЕТИ", "NEW ROLE: GRID OPERATOR": "НОВАЯ РОЛЬ: ОПЕРАТОР СЕТИ",
    "GRP": "ГР.", "RHR OUT ℃": "RHR ВЫХ. ℃", "SI FLOW t/h": "РАСХ. САОЗ t/h",
    "NUC INST": "НФК", "CORE/FEED": "АЗ/ПИТ.", "SAFETY/CVCS": "СБ/ПОДП.", "SAFETY/PCV": "СБ/ГО", "MIMIC": "СХЕМА", "LOG/MAINT": "ЖУРН./ТО",
    "MAIN CONTROL BOARD": "БЛОЧНЫЙ ЩИТ УПРАВЛЕНИЯ", "SHDN GRP S": "ГР. ОСТ. S", "RWST / CCW": "RWST / ПК", "CV SPRAY": "СПРИНКЛ.", "NUCLEAR INSTRUMENTATION": "НЕЙТРОННО-ФИЗИЧЕСКИЙ КОНТРОЛЬ", "SOURCE RANGE SR": "ДИАП. ИСТОЧН. SR",
    "COUNT s": "СЧЁТ s", "INTERM IR": "ПРОМЕЖ. IR", "BLOCK": "БЛОК.", "P-10 BLOCK": "БЛОК. P-10", "PERMISSIVES": "РАЗРЕШЕНИЯ", "CAUSE": "ПРИЧ.",
    "C-5 LO LOAD": "C-5 НАГР. Н", "PERIOD LO": "ПЕРИОД Н", "AXIAL DIFF ΔI": "АКС. ОФФСЕТ ΔI", "STARTUP / ECP": "ПУСК / ECP", "STARTUP / 1/M": "ПУСК / 1/M", "PHYSICS": "ФИЗИКА",
    "ECP CRIT BORON": "КРИТ. БОР ECP", "1/M EXTRAP": "ЭКСТР. 1/M", "1/M CRIT ROD POS": "КРИТ. ПОЛ. 1/M", "STABLE": "УСТ.", "STABLE TIME": "ВРЕМЯ УСТ.", "POWER PR (UP/LOW)": "МОЩН. PR (В/Н)",
    "1/M CURVE": "КРИВАЯ 1/M", "NUC INST REC": "САМОПИС. НФК", "CORE / FEEDWATER": "АКТИВНАЯ ЗОНА / ПИТАТЕЛЬНАЯ ВОДА", "ROD BANK POS": "ПОЛ. ГРУПП", "BANK": "ГРУППА", "MARGIN / AXIAL XE": "ЗАПАС / АКС. XE",
    "AXIAL ΔI": "АКС. ΔI", "DNBR MGN": "ЗАПАС DNBR", "NET REACT": "РЕАКТ. СУМ.", "ΔI DEV CONT": "ОТКЛ. ΔI", "STORAGE CST": "БАКИ CST", "CST-A LEVEL": "УР. CST-A",
    "CST-B LEVEL": "УР. CST-B", "SG LVL CTRL": "РЕГ. УР. ПГ", "MAIN V": "ОСН. КЛ.", "FW FLOW": "РАСХ. ПВ", "STM FLOW": "РАСХ. ПАРА", "AXIAL FLUX AFD (ΔI) MAP": "ДИАГРАММА AFD (ΔI)",
    "ALLOWED BAND": "ДОПУСТ. ЗОНА", "TARGET BAND (±5%)": "ЦЕЛЕВ. ЗОНА (±5%)", "TRACE": "СЛЕД", "4-LOOP MONITOR": "КОНТРОЛЬ 4 ПЕТЕЛЬ", "FLOW %": "РАСХ. %", "COLD ℃": "ХОЛ. ℃",
    "MAIN FP": "ОСН. ПН", "SG BLOWDOWN SGBD": "ПРОДУВКА ПГ SGBD", "BD FLOW": "РАСХ. ПР.", "SEC COND": "ЭЛПР. 2К", "SG FOUL": "ЗАГР. ПГ", "RCP SEAL INJ": "УПЛ. ВОДА ГЦН",
    "SEAL FLOW": "РАСХ. УПЛ.", "NO.1 SEAL T": "Т УПЛ. №1", "SEAL MON": "КОНТР. УПЛ.", "TEMP HI": "ТЕМП. В", "SEAL FAIL": "УПЛ. НЕИСПР", "RCS LEAK": "ТЕЧЬ 1К",
    "TURBINE / CONDENSATE": "ТУРБИНА / КОНДЕНСАТ", "TURB AUX / MSR": "ВСПОМ. ТУРБ. / СПП", "GLAND STEAM": "ПАР УПЛ.", "LP MOIST": "ВЛАЖН. ЦНД", "VIB/DIFF EXP": "ВИБР. / ОТН. РАСШ.", "VIB / DIFF EXP (BWR)": "ВИБР. / ОТН. РАСШ.",
    "VIB / DIFF EXP (HP-IP-LP)": "ВИБР. / ОТН. РАСШ. (ВД-СД-НД)", "REHEATER MSR": "ПЕРЕГРЕВ. СПП", "INTCPT V": "ОТСЕЧН. КЛ.", "DIFF EXP": "ОТН. РАСШ.", "BRG TEMP": "Т ПОДШ.", "CASING T": "Т КОРПУСА",
    "SPEED (1800 rpm)": "ОБОРОТЫ (1800 rpm)", "SPEED (1800 rpm) / EHC": "ОБОРОТЫ (1800 rpm) / ЭГСР", "SPEED (3000 rpm) / BYPASS": "ОБОРОТЫ (3000 rpm) / БРОУ", "HOLD RPM": "ВЫДЕРЖКА", "DUMP CTRL": "РЕГ. БРУ", "FREQ": "ЧАСТ.",
    "VOLT": "НАПР.", "SYNCHRO": "СИНХР.", "COND PUMP": "КОНД. НАС.", "COND PUMP CP": "КОНД. НАСОС CP", "COND PUMP CEP": "КОНД. НАСОС", "CD FLOW": "РАСХ. КОНД.",
    "CD CONDUCT": "ЭЛПР. КОНД.", "POLISHER / HTR": "БОУ / ПОДОГР.", "POLISHER CF+CD / HTR": "БОУ CF+CD / ПОДОГР.", "DEMIN A": "ФСД A", "DEMIN B": "ФСД B", "DM WATER": "ОБЕСС. ВОДА",
    "DM TANK": "БАК ОВ", "CONDUCT": "ЭЛПР.", "MAKE": "ВЫРАБ.", "STEAM DUMP": "СБРОС ПАРА", "DUMP FLOW": "РАСХ. СБР.", "DUMP VLV": "КЛ. СБР.",
    "SAFETY / CVCS": "СИСТЕМЫ БЕЗОПАСНОСТИ / ПОДПИТКА-ПРОДУВКА", "ECCS / WATER SOURCE": "САОЗ / ЗАПАС ВОДЫ", "SUMP": "ПРИЯМОК", "ACCUMULATORS ACC ×4": "ГИДРОЁМКОСТИ ACC ×4", "N2 PRESS": "ДАВЛ. N2", "TANK LEVEL": "УР. БАКА",
    "MOTOR IV": "ЭЛ. ЗАДВ.", "LOW PRESS SI": "САОЗ НД", "ACC INJ FLOW": "РАСХ. ГЕ", "EMERG BUS 6.9kV / OFFSITE": "АВАР. ШИНЫ 6.9 kV / СЕТЬ", "OFFSITE": "ВНЕШ. СЕТЬ", "NORM": "НОРМ",
    "LOST": "НЕТ", "CCW / SEA WATER SW": "ПК / МОРСКАЯ ВОДА SW", "EMERG DIESEL EDG": "АВАР. ДИЗЕЛЬ EDG", "A SYNC": "A СИНХ", "B SYNC": "B СИНХ", "EDG-A LOAD": "НАГР. EDG-A",
    "EDG-B LOAD": "НАГР. EDG-B", "ANNULUS EXH / RAD": "ВЫТЯЖКА / РАДИАЦИЯ", "HEPA DP": "ΔP HEPA", "EXH DMPR": "ШИБЕР", "H2 RECOMB": "РЕКОМБ. H2", "INTERLOCKS": "БЛОКИРОВКИ",
    "AUTO REACTOR TRIP": "АВТ. АЗ РЕАКТОРА", "PRESS / POWER / SG": "ДАВЛ. / МОЩН. / ПГ", "P-6 SR HV PROT": "P-6 ЗАЩ. ВН SR", "SR NOT BLOCKED TRIP": "АЗ: SR НЕ БЛОКИР.", "P-10 LOW SETPT PROT": "P-10 ЗАЩ. НИЗК. УСТ.", "ROD WITHDRAWAL BLOCK": "ЗАПРЕТ ИЗВЛЕЧЕНИЯ",
    "LOW RCS FLOW TRIP": "АЗ: МАЛ. РАСХОД 1К", "P-7/P-8 LOOP FLOW": "P-7/P-8 РАСХ. ПЕТЕЛЬ", "COND PUMP PROT": "ЗАЩ. КОНД. НАС.", "HOTWELL LEVEL LO": "УР. КОНД-СБ. Н", "MAIN FEED PUMP PROT": "ЗАЩ. ОСН. ПН", "LOW VAC TRIP": "ОТКЛ: НИЗК. ВАК.",
    "VACUUM LO": "ВАКУУМ Н", "TG RESET / HOLD BLOCK": "ЗАПРЕТ ВЗВОДА ТГ", "OIL / VAC / WARM": "МАСЛО / ВАК. / ПРОГР.", "STEAM DUMP OPEN BLOCK": "ЗАПРЕТ СБРОСА ПАРА", "SYNC CLOSE BLOCKED": "ЗАПРЕТ СИНХРОНИЗ.", "SPEED / PHASE HI": "ОБОР. / ФАЗА",
    "RCP SEAL / OIL PROT": "ЗАЩ. УПЛ. / МАСЛА ГЦН", "SEAL W / OIL LOST": "ПОТЕРЯ УПЛ. / МАСЛА", "CVCS (VCT/TANKS/DEMIN)": "CVCS (VCT/БАКИ/ФСД)", "VCT LEVEL": "УР. VCT", "BAT BORIC": "БОР. К-ТА", "PRIM WTR": "ЧИСТ. ВОДА",
    "LTDN TEMP": "Т ПРОДУВ.", "LTDN ORIFICE": "ШАЙБА ПРОД.", "RCS COND": "ЭЛПР. 1К", "PZR / TANK PRT": "КД / БАК PRT", "PRT LEVEL": "УР. PRT", "PRT TEMP": "Т PRT",
    "PRT PRESS": "ДАВЛ. PRT", "PZR HEATERS": "ТЭН КД", "PZR SPRAY": "ВПРЫСК КД", "CV PRESS": "ДАВЛ. ГО", "CV TEMP": "Т В ГО", "SYSTEM BOARD": "МНЕМОСХЕМА",
    "SAFETY INJ / RHR": "САОЗ / РАСХОЛ.", "RCS / CONTAINMENT": "1 КОНТУР / ГО", "EXTR": "ОТБОР", "GEN / COND / AFW": "ГЕН. / КОНД. / АПВ", "AUX FEED AFW": "АВАР. ПИТ. AFW", "RECORDS / MAINTENANCE": "ЖУРНАЛ / ТЕХОБСЛУЖИВАНИЕ",
    "EQUIPMENT:": "ОБОРУД.:", "FORM M-61-01": "ФОРМА M-61-01", "UNIT:": "БЛОК:", "SHIFT 2 MAINT CREW": "СМЕНА 2, РЕМ. БРИГ.", "COUNT:": "КОЛ-ВО:", "SIGN": "ПОДП.",
    "APPROVED": "УТВ.", "FAULT": "ОТКАЗ", "RCP SEAL": "УПЛ. ГЦН", "SG TUBES": "ТРУБКИ ПГ", "RUPTURE DISK": "РАЗР. МЕМБРАНА", "CCW PUMPS": "НАСОСЫ ПК",
    "EMERG DIESEL": "АВАР. ДИЗЕЛЬ", "CVCS DEMIN": "ФСД CVCS", "SG BLOWDOWN": "ПРОДУВКА ПГ", "TEST/BACKTRACK": "ОПРОБ./ОТКАТ", "FAULTS / BACKTRACK": "ОТКАЗЫ / ОТКАТ", "FAULT TEST / BACKTRACK": "ОПРОБ. ОТКАЗОВ / ОТКАТ",
    "FAULTS": "ОТКАЗЫ", "RANDOM FAULTS": "СЛУЧ. ОТКАЗЫ", "AUTO LOG": "АВТОЗАПИСЬ", "AUTO LOG AFTER 5 min": "АВТОЗАПИСЬ ЧЕРЕЗ 5 min", "AUTO LOGGED AFTER 5 MIN": "АВТОЗАПИСЬ ЧЕРЕЗ 5 min", "BACK": "НАЗАД",
    "STAT": "СОСТ.", "NO HISTORY": "НЕТ ЗАПИСЕЙ", "APRM HI": "APRM В", "S/P TEMP HI": "Т ББ В", "S/P TEMP": "Т ББ", "S/P LEVEL": "УР. ББ",
    "DW PRESS": "ДАВЛ. СШ", "SOURCE RANGE SRM ×4": "ДИАП. ИСТОЧН. SRM ×4", "DET DRIVE": "ПРИВОД ДЕТ.", "RODS OUT": "ИЗВЛ. СТ.", "CRD HYDRAULIC / SDV": "ГИДРАВЛИКА СУЗ / SDV", "SDV DRAIN": "ДРЕНАЖ SDV",
    "INTERM IRM (10 RNG)": "ПРОМЕЖ. IRM (10 ДИАП.)", "RANGE SEL": "ВЫБОР ДИАП.", "POWER APRM (FLOW BIAS)": "МОЩН. APRM (ПО РАСХОДУ)", "SCRAM SETPT": "УСТАВКА АЗ", "MODE SW / ROD BLOCK": "РЕЖИМ / ЗАПРЕТ ИЗВЛ.", "RX MODE": "РЕЖ. РЕАКТ.",
    "REFUEL": "ПЕРЕГ", "MODE SD": "РЕЖ. ОСТ.", "APRM DEV": "ОТКЛ. APRM", "RECIRC / MG SPEED": "РЕЦИРК. / ОБОР. MG", "BWR POWER / FLOW MAP (MELLLA+)": "КАРТА МОЩНОСТЬ / РАСХОД (MELLLA+)", "ALLOWED REGION": "ДОПУСТ. ОБЛ.",
    "OSCILLATION / APRM LIMIT": "КОЛЕБАНИЯ / ПРЕДЕЛ APRM", "ROD LINE": "ЛИНИЯ СТ.", "FEED VLV FCV-101": "ПИТ. КЛАПАН FCV-101", "FEED VLV LCV-101": "ПИТ. КЛАПАН LCV-101", "RPV LVL TRIP": "АЗ: УР. КР", "RPV LEVEL (1/3 ELEM)": "УРОВЕНЬ КР (1/3 ИМП.)",
    "DRUM LVL (1/3 ELEM)": "УР. БАРАБАНА (1/3 ИМП.)", "LVL CTRL": "РЕГ. УР.", "RFP (2 TURB + MOTOR)": "ПН (2 ТУРБО + ЭЛЕКТРО)", "RX CLEANUP RWCU": "ОЧИСТКА ВОДЫ RWCU", "RX COND": "ЭЛПР. ВОДЫ", "RX SILICA": "КРЕМНИЙ",
    "RECIRC LOOPS A/B": "ПЕТЛИ РЕЦИРК. A/B", "THERMAL / JET PUMPS": "ТЕПЛ. ЗАПАС / СТРУЙН. НАС.", "MCPR MGN": "ЗАПАС MCPR", "JET M-RATIO": "M СТР. НАС.", "DIFFUSER ΔP": "ΔP ДИФФ.", "RX STEAM": "ПАР РЕАКТ.",
    "TO DEMIN": "НА ФСД", "TO COND": "В КОНД.", "TO ATM": "В АТМ.", "ATM": "АТМ.", "RUNNING": "В РАБОТЕ", "STATOR CURR": "ТОК СТАТОРА", "REACTIVE PWR": "РЕАКТ. МОЩН.", "PWR FACTOR": "COS φ", "SJAE/OG": "ЭЖ./ГАЗЫ", "EHC PRESS": "ДАВЛ. ЭГСР", "COND / EJECTOR SJAE": "КОНД. / ЭЖЕКТОР SJAE", "HOTWELL (DEAERATING)": "КОНДЕНСАТОСБ. (ДЕАЭР.)", "SAFETY / MARK-II PCV": "СИСТЕМЫ БЕЗОПАСНОСТИ / ГО MARK-II",
    "MARK-II PCV D/W / S/P / N₂": "ГО MARK-II: СШ / ББ / N₂", "N₂ MAKEUP": "ПОДП. N₂", "PCV VENT VLV": "КЛ. ВЕНТ. ГО", "RHR (5 MODES)": "РАСХОЛ. RHR (5 РЕЖ.)", "RHR FLOW": "РАСХ. RHR", "RHR MODE": "РЕЖ. RHR",
    "ECCS / SLC / ADS": "САОЗ / SLC / ADS", "SLC BORON": "БОР SLC", "RCW / SEA WATER RSW": "ПК RCW / МОРСК. ВОДА RSW", "RCW TEMP": "Т RCW", "EMERG DIESEL 3 DIV / 6.9kV BUS": "ДИЗЕЛИ 3 КАНАЛА / ШИНЫ 6.9 kV", "6.9kV EMERG": "6.9 kV АВАР.",
    "AUTO SCRAM PROT": "АВТ. АЗ", "PRESS / LVL / APRM": "ДАВЛ. / УР. / APRM", "APRM / PERIOD": "APRM / ПЕРИОД", "IRM RANGE HI PROT": "ЗАЩ. ДИАП. IRM В", "RECIRC FAST SPEED PERMIT": "РАЗР. БЫСТР. РЕЦИРК.", "FEED >=20%": "ПИТ. ВОДА >=20%",
    "HI LEVEL L8 PROT": "ЗАЩ. ВЫС. УР. L8", "TURBINE / FEED STOP": "СТОП ТУРБ. / ПИТ.", "MSIV CLOSED SCRAM": "АЗ: MSIV ЗАКР.", "RUN MODE MSIV": "РЕЖ. РАБ. MSIV", "LUBE OIL PROT": "ЗАЩ. ПО МАСЛУ", "BRG OIL LOST": "НЕТ МАСЛА ПОДШ.",
    "OFFGAS H2 ISOL": "ОТСЕЧ. ГАЗОВ H2", "RECOMB H2 > 4%": "РЕКОМБ. H2 > 4%", "SGTS / STACK": "SGTS / ТРУБА", "BLDG VACUUM": "РАЗРЕЖ. ЗД.", "STACK RAD": "РАД. ТРУБЫ", "SGTS TRAIN": "НИТКА SGTS",
    "OFFGAS RECOMB / HWC": "РЕКОМБ. ГАЗОВ / HWC", "RECOMB T": "Т РЕКОМБ.", "OUTLET H₂": "H₂ ВЫХ.", "RECOMB": "РЕКОМБ.", "CORE VOID": "ПАРОСОД.", "CRD RODS": "СТЕРЖНИ СУЗ",
    "APRM POWER": "МОЩН. APRM", "RECIRC WATER": "ВОДА РЕЦИРК.", "REACTOR / RECIRC / PCV": "РЕАКТОР / РЕЦИРК. / ГО", "STEAM / TURB / FEED": "ПАР / ТУРБ. / ПИТ.", "GEN / CW / COND": "ГЕН. / ЦВ / КОНД.", "LP HEATER": "ПНД",
    "AIR EJECTOR SJAE": "ЭЖЕКТОР SJAE", "OFFGAS RECOMBINER": "РЕКОМБИНАТОР ГАЗОВ", "FEED PUMPS RFP": "ПИТ. НАСОСЫ RFP", "CRD HYDRAULIC": "ГИДРАВЛИКА СУЗ", "UNIT 8 COAL-FIRED N600-16.7/538/538": "БЛОК 8 УГОЛЬНЫЙ N600-16.7/538/538", "UNIT 8 COAL-FIRED": "БЛОК 8 УГОЛЬНЫЙ",
    "COAL/FIRE": "УГОЛЬ/ГОР.", "BOILER/FEED": "КОТЁЛ/ПИТ.", "FLUE GAS AQCS": "ОЧИСТКА ГАЗ.", "DRUM PRESS HI": "ДАВЛ. БАР. В", "FLUE GAS O2": "O2 В ГАЗАХ", "FLUE GAS O₂": "O₂ В ГАЗАХ",
    "OUTLET NOx": "NOx ВЫХ.", "OUTLET SOx": "SOx ВЫХ.", "FURN DRAFT": "РАЗР. ТОПКИ", "ALLOW RAMP": "ДОП. НАБОР", "TURB VIB": "ВИБР. ТУРБ", "COAL / COMBUSTION": "УГОЛЬ / ГОРЕНИЕ",
    "COAL BUNKERS A-E": "БУНКЕРЫ УГЛЯ A-E", "BUNKER A": "БУНКЕР A", "BUNKER B": "БУНКЕР B", "BUNKER C": "БУНКЕР C", "BUNKER D": "БУНКЕР D", "BUNKER E": "БУНКЕР E",
    "COAL FEED": "ПОДАЧА УГЛЯ", "MILL OUT TEMP (LIMIT 85℃)": "Т ЗА МЕЛЬН. (ПРЕД. 85℃)", "MILL A OUT": "МЕЛЬН. A", "MILL B OUT": "МЕЛЬН. B", "MILL C OUT": "МЕЛЬН. C", "MILL D OUT": "МЕЛЬН. D",
    "MILL E OUT": "МЕЛЬН. E", "Mill-A": "М-A", "Mill-B": "М-B", "Mill-C": "М-C", "Mill-D": "М-D", "Mill-E": "М-E",
    "BMS / OIL SUPPORT": "BMS / МАЗУТ. ПОДСВ.", "BMS START": "ПУСК BMS", "O₂ TRIM": "КОРР. O₂", "MFT TRIP": "ОСТАНОВ MFT", "COMB AIR": "ВОЗДУХ", "FUEL HT": "ТЕПЛО ТОПЛ.",
    "MILLS A-E / CONVEYOR": "МЕЛЬНИЦЫ A-E / КОНВЕЙЕР", "MILL": "МЕЛЬН.", "FEED %": "ПОДАЧА %", "FLAME %": "ФАКЕЛ %", "CONVEYOR": "КОНВЕЙЕР", "SH / RH SPRAY CONTROL": "ВПРЫСКИ ПП / ПРОМПП",
    "DRUM TSAT": "Т НАС. БАР.", "SUPHT ΔT": "ΔT ПЕРЕГР.", "SH SPRAY": "ВПРЫСК ПП", "RH SPRAY": "ВПРЫСК ПРОМ", "BALANCED DRAFT (PAF/FDF/IDF)": "УРАВНОВ. ТЯГА (PAF/FDF/IDF)", "SH / RH STEAM & METAL TEMP": "Т ПАРА И МЕТАЛЛА ПП / ПРОМПП",
    "SH METAL": "МЕТАЛЛ ПП", "RH METAL": "МЕТ. ПРОМПП", "BOILER HEAT BALANCE": "ТЕПЛОВОЙ БАЛАНС КОТЛА", "GROSS": "БРУТТО", "HOUSE": "СОБСТВ.", "COAL USED": "РАСХ. УГЛЯ",
    "BOILER / FEEDWATER": "КОТЁЛ / ПИТАТЕЛЬНАЯ ВОДА", "SOOTBLOWERS / FOULING": "ОБДУВКА / ЗАГРЯЗНЕНИЕ", "BLR FOUL": "ЗАГР. КОТЛА", "WALL SOOT": "САЖА ЭКР.", "SH SOOT": "САЖА ПП", "BOILER WATER (PO₄ / AVT / CBD)": "КОТЛОВАЯ ВОДА (PO₄ / AVT / CBD)",
    "CONT BD": "НЕПР. ПРОД.", "BLOWDN": "ПРОДУВКА", "DRUM / NAT CIRC": "БАРАБАН / ЕСТ. ЦИРК.", "DRUM IND LVL": "УР. БАР. ИНД", "DRUM INV LVL": "УР. БАР. ПР", "BUBBLES": "ПУЗЫРИ",
    "NAT CIRC": "ЕСТ. ЦИРК.", "DRUM TOP T": "Т ВЕРХА БАР.", "DRUM BTM T": "Т НИЗА БАР.", "DRUM T-B ΔT": "ΔT ВЕРХ-НИЗ", "FEED PUMPS BFP (2 TURB + MOTOR)": "ПИТ. НАСОСЫ BFP", "FEED/DRUM PROT": "ЗАЩ. ПИТ./БАР.",
    "FEED PUMP PROT": "ЗАЩ. ПИТ. НАСОСА", "HW CTRL": "РЕГ. КСБ", "AUX / STATOR COOL": "ВСПОМ. / ОХЛ. СТАТОРА", "STATOR CW": "ОХЛ. СТАТ.", "REHEATER RH": "ПРОМПЕРЕГРЕВ", "CROSSOVER": "ПЕРЕПУСК",
    "HP BYPASS": "БРОУ ВД", "LP BYPASS": "БРОУ НД", "HP/LP BYPASS": "БРОУ ВД/НД", "COND / CW / VAC PUMP": "КОНД. / ЦВ / ВАК. НАСОС", "VAC PUMP": "ВАК. НАС.", "ROTOR STRESS / LIFE": "НАПРЯЖ. РОТОРА / РЕСУРС",
    "HP CASING T": "Т ЦВД", "IP CASING T": "Т ЦСД", "ALLOW RATE": "ДОП. СКОР.", "LIFE %": "РЕСУРС %", "FLUE GAS AQCS / INTERLOCKS": "ОЧИСТКА ГАЗОВ AQCS / БЛОКИРОВКИ", "SCR DENOx (NOx LIMIT ≦45 ppm)": "SCR ОЧИСТКА ОТ NOx (≦45 ppm)",
    "INLET NOx": "NOx ВХ.", "INLET SOx": "SOx ВХ.", "NH₃ SLIP": "ПРОСКОК NH₃", "NH3 SLIP": "ПРОСК. NH3", "CATALYST T": "Т КАТАЛИЗ.", "NH₃ CTRL": "РЕГ. NH₃",
    "ESP (4 FIELDS, ≦10 mg/m³)": "ЭЛЕКТРОФИЛЬТР (4 ПОЛЯ, ≦10 mg/m³)", "DUST OUT": "ПЫЛЬ ВЫХ.", "FLD 1/2 VOLT": "U ПОЛЕЙ 1/2", "FLD 3/4 VOLT": "U ПОЛЕЙ 3/4", "WET LIMESTONE FGD (SOx ≦25 ppm)": "МОКРАЯ СЕРООЧИСТКА (SOx ≦25 ppm)", "ABSORB pH": "pH АБСОРБ.",
    "GYPSUM": "ГИПС", "CIRC P-1": "ЦИРК. P-1", "CIRC P-2": "ЦИРК. P-2", "CIRC P-3": "ЦИРК. P-3", "OXID BLWR": "ВОЗД. ОКИСЛ", "LIMESTONE SLURRY / ASH / CEMS": "ИЗВЕСТНЯК / ЗОЛА / CEMS",
    "LIME CTRL": "РЕГ. ИЗВ.", "LIME FEED": "ПОДАЧА ИЗВ", "LIME VLV": "КЛ. ИЗВ.", "LIMITS": "НОРМЫ", "CEMS EMISSION SUMMARY": "СВОДКА ВЫБРОСОВ CEMS", "DUST": "ПЫЛЬ",
    "EMISSION": "ВЫБРОСЫ", "GAH FOUL": "ЗАГР. РВП", "AIR HEATER GAH (LJUNGSTROM)": "РВП GAH (ЮНГСТРЕМ)", "AIR HEATER GAH": "РВП GAH", "FOULING": "ЗАГРЯЗН.", "PREHEAT T": "Т ПОДОГР.",
    "MASTER FUEL TRIP MFT": "ОСТАНОВ КОТЛА MFT", "FLAME / LVL / DRAFT": "ФАКЕЛ / УР. / ТЯГА", "FURNACE PURGE PERMIT": "РАЗР. ВЕНТ. ТОПКИ", "300 s PURGE": "ВЕНТИЛЯЦИЯ 300 s", "FLAME LOSS PROT": "ЗАЩ. ПОГАС. ФАКЕЛА", "ALL FLAME DET": "ВСЕ ДАТЧ. ФАКЕЛА",
    "FURNACE PRESS PROT": "ЗАЩ. ДАВЛ. ТОПКИ", "PUFF / IMPLOSION": "ХЛОПОК / ИМПЛОЗИЯ", "MILL OUTLET HI TEMP PROT": "ЗАЩ. Т ЗА МЕЛЬНИЦЕЙ", "COAL DUST FIRE (>85℃)": "ПОЖАР ПЫЛИ (>85℃)", "EMISSION LIMIT PROT": "ЗАЩ. ПО ВЫБРОСАМ", "NOx/SOx/DUST HI": "NOx/SOx/ПЫЛЬ В",
    "BOILER / FIRE / DRAFT": "КОТЁЛ / ГОР. / ТЯГА", "OUTLET DAMPER": "ВЫХ. ШИБЕР", "DMPR": "ШИБЕР", "AIR FLOW": "РАСХ. ВОЗД", "BURNERS A-E": "ГОРЕЛКИ A-E", "ECON ECO": "ЭКОНОМ.",
    "TWO-PHASE": "ДВУХФАЗН.", "STEAM / RH / TURB": "ПАР / ПРОМ / ТУРБ.", "METAL T": "Т МЕТ.", "GEN / COND / FEED": "ГЕН. / КОНД. / ПИТ.", "PULVERIZERS": "МЕЛЬНИЦЫ", "INDUCED DRAFT FAN IDF": "ДЫМОСОС IDF",
    "FORCED DRAFT FAN FDF": "ДУТЬЕВОЙ ВЕНТ. FDF", "BOILER FEED PUMPS": "ПИТ. НАСОСЫ КОТЛА", "SCR DENOx": "SCR (NOx)", "SCR DeNOx": "SCR (NOx)", "PRECIPITATOR ESP": "ЭЛ.ФИЛЬТР ESP", "FGD CIRC PUMP": "ЦИРК. НАСОС FGD",
    "SOOTBLOWER": "ОБДУВОЧН. АППАРАТ", "CONDENSER VACUUM PUMP": "ВАКУУМ-НАСОС КОНД.", "COAL": "УГОЛЬ", "CHEM/FINES": "ХИМ./ШТРАФ", "SOOTBLOW": "ОБДУВКА", "WALL": "ЭКРАН",
    "FSNL": "ХХ", "AIR INLET / COMPRESSOR / COMBUSTOR": "ВОЗДУХОЗАБОР / КОМПРЕССОР / КАМЕРА СГОРАНИЯ", "FILTER FOULING": "ЗАГР. ФИЛЬТРА", "CLEAN": "ЧИСТ.", "ANTI-ICING": "ПРОТИВООБЛ.", "FOGGING": "ТУМАН",
    "AMBIENT CONDITIONS": "НАРУЖНЫЕ УСЛОВИЯ", "REL HUMIDITY": "ВЛАЖН.", "COMP FOULING": "ЗАГР. КОМПР.", "IGV / BLEED / WASH": "ВНА / ОТБОР / ПРОМЫВКА", "WATER WASH": "ПРОМЫВКА", "ONLINE": "НА ХОДУ",
    "SHUTOFF VLV": "ОТСЕЧН. КЛ.", "COMBUSTION DYNAMICS": "ПУЛЬС. ГОР.", "PILOT": "ПИЛОТ", "PREMIX": "ПРЕДС", "TRANSFER": "ПЕРЕХОД", "FIRING TEMP": "Т СГОР.",
    "1ST BLADE METAL": "МЕТ. РЛ-1", "COMP OUTLET": "ЗА КОМПР.", "GT AUTO PROTECTIVE TRIP": "АВТ. ОТКЛ. ГТ", "ST AUTO PROTECTIVE TRIP": "АВТ. ОТКЛ. ПТ", "HRSG PURGE PERMISSIVE": "РАЗР. ПРОДУВКИ КУ", "PRE-IGNITION PURGE COMPLETE": "ПРОДУВКА ЗАВЕРШЕНА",
    "TIT / BLADE TEMP PROTECTION": "ЗАЩ. TIT / Т ЛОПАТОК", "1ST BLADE > 945℃": "РЛ-1 > 945℃", "DLN DYNAMICS / LBO": "ПУЛЬС. DLN / СРЫВ", "LOW-LOAD PREMIX BLOWOUT PROTECTION": "ЗАЩ. ОТ СРЫВА ПЛАМЕНИ", "HP/IP/LP LEVEL ABNORMAL": "УР. ВД/СД/НД НЕ В НОРМЕ", "SSS CLUTCH PROTECTION": "ЗАЩ. МУФТЫ SSS",
    "SPEED MISMATCH ENGAGE BLOCKED": "РАЗН. ОБОР.: ЗАПРЕТ", "SPEED / PHASE ERROR TOO LARGE": "ОБОР. / ФАЗА: РАССОГЛ.", "LUBE / LIFT OIL PROTECTION": "ЗАЩ. ПО МАСЛУ", "BEARING OIL PRESS LOST": "НЕТ ДАВЛ. МАСЛА ПОДШ.", "HRSG / CONDENSATE": "КОТЁЛ-УТИЛИЗАТОР / КОНДЕНСАТ", "REHEAT TEMP": "Т ПРОМПЕР.",
    "STEAM TURBINE / POWER SUPPLY": "ПАРОВАЯ ТУРБИНА / ЭЛЕКТРОСНАБЖЕНИЕ", "ST AUXILIARIES": "ВСПОМ. ПТ", "SSS CLUTCH": "МУФТА SSS", "CLUTCH": "МУФТА", "ENGAGE": "ВКЛ.", "STATIC STARTER SFC": "СТАТ. ПУСК. УСТР. SFC",
    "STATION POWER": "СОБСТВ. НУЖДЫ", "STATION BUS OK": "ШИНЫ НОРМ.", "BLACK START DG": "ДГ АВТОНОМН. ПУСКА", "MAINTENANCE": "РЕМОНТ", "INLET FILTER HOUSE": "ВХ. ФИЛЬТР", "DLN COMBUSTOR NOZZLE": "ГОРЕЛКИ DLN",
    "HRSG SCR DeNOx": "SCR КУ (NOx)", "UNIT 10 PS-01 1,932MW": "БЛОК 10 ГАЭС-01 1 932 MW", "RUNNER LOAD / PULSE": "НАГР. РК / ПУЛЬС.", "GATE TIMING": "ВРЕМЯ НА", "WATERWAY / PUMP-TURBINE": "ВОДОВОД / НАСОС-ТУРБИНА", "UPPER RES / SPILLWAY": "ВЕРХ. БАССЕЙН",
    "SPILL POS": "ОТКР. ВОДОСБР", "INFLOW": "ПРИТОК", "INTAKE G": "ЗАТВОР ВП", "SPILL CTRL": "УПР. ВОДОСБР", "CLOSE −": "ЗАКР −", "OPEN ＋": "ОТКР ＋",
    "SPILLWAY": "ВОДОСБРОС", "TRASH RACK / LOWER RES": "РЕШЁТКА / НИЖ. БАССЕЙН", "RACK DP": "ΔP РЕШ.", "RAKE": "ЧИСТ.", "RAKE RUN": "ВКЛ", "RAKING": "ИДЁТ",
    "RAKE LEFT": "ОСТ. ОЧИСТ.", "WATER BAL": "БАЛАНС ВОДЫ", "SURGE TANK / HAMMER": "УРАВН. БАК", "SURGE DEV": "ОТКЛ. УР.", "HAMMER": "ГИДРОУДАР", "PIPE LOSS": "ПОТЕРИ",
    "WAVE SPD": "СКОР. ВОЛНЫ", "TRAVEL Tr": "ФАЗА Tr", "SURGE SPD": "СКОР. УР.", "LAST PEAK": "ПОСЛ. ПИК", "WATERWAY / SURGE TANK MIMIC": "СХЕМА ВОДОВОДА / УР. РЕЗЕРВУАРА", "KUROKAWA": "КУРОКАВА",
    "RACK": "РЕШЁТКА", "SURGE TANK": "УР. РЕЗ.", "3 PENSTOCKS": "3 ВОДОВОДА", "TATARAGI": "ТАТАРАГИ", "CONST": "ПОСТ.", "THRUST BEARINGS (6)": "ПОДПЯТНИКИ (6)",
    "NO.1 THRUST": "ПОДП. №1", "NO.2 THRUST": "ПОДП. №2", "NO.3 THRUST": "ПОДП. №3", "NO.4 THRUST": "ПОДП. №4", "NO.5 THRUST": "ПОДП. №5", "NO.6 THRUST": "ПОДП. №6",
    "CAVITATION / ROUGH ZONE": "КАВИТАЦИЯ / НЕСПОК. ЗОНА", "PULSE": "ПУЛЬС.", "TURB EFF": "КПД ТУРБ", "PLANT σp": "σp СТ.", "ROTOR / COOLING / SEAL": "РОТОР / ОХЛАЖД. / УПЛОТН.", "ROTATION": "ВРАЩЕНИЕ",
    "IN SYNC": "СИНХР.", "BRAKE ON": "ТОРМОЗ", "STEADY": "СТАБ.", "PUMP-TURBINE EFF MAP": "ДИАГРАММА КПД НАСОС-ТУРБИНЫ", "TURB η": "η ТУРБ.", "PUMP η": "η НАС.",
    "TURB/PUMP η": "η ТУРБ./НАС.", "6 UNITS / AUX / GIS": "6 АГРЕГАТОВ / СН / КРУЭ", "6 PUMP-TURBINES": "6 НАСОС-ТУРБИН", "NO.1–4 CONST 303MW / NO.5–6 DFIM 360MW": "№1–4 ПОСТ. 303 MW / №5–6 DFIM 360 MW", "6 PUMP-TURBINES DATA": "ДАННЫЕ 6 НАСОС-ТУРБИН", "PHASE": "ФАЗА",
    "THRUST": "ПОДПЯТН.", "GUIDE": "НАПР. ПОДШ", "SEAL W": "УПЛ. ВОДА", "BRAKE": "ТОРМОЗ", "ALL UNITS / PUMP START": "ВСЕ АГРЕГАТЫ / ПУСК НАС.", "ALL PUMP": "ВСЕ НАС.",
    "ALL STBY": "ВСЕ РЕЗ.", "GRID TRIP": "СБРОС", "EMERG STOP": "АВАР. СТОП", "DFIM NO.5/6 PUMP CTRL": "УПР. НАС. DFIM №5/6", "NO.5 SLIP": "СКОЛЬЖ. №5", "NO.6 SLIP": "СКОЛЬЖ. №6",
    "DFIM OK": "DFIM НОРМ", "PUMP AFC": "АРЧ НАС.", "PHASE PMP": "НАС. ПО ОЧ.", "NO.5 PUMP": "НАС. №5", "NO.6 PUMP": "НАС. №6", "500kV LINES / SYNC": "ВЛ 500 kV / СИНХР.",
    "500kV LINE 1": "ВЛ 500 kV 1", "500kV LINE 2": "ВЛ 500 kV 2", "GRID AFC": "АРЧ СЕТИ", "GRID LOOP": "СЕТЬ", "BLACK START EDG": "ДГ АВТОНОМН. ПУСКА", "EMERG EDG": "АВАР. ДГ",
    "EDG LOAD": "НАГР. ДГ", "OIL UNIT OPU / AIR TANK": "МНУ OPU / ВОЗДУХОСБ.", "OIL UNIT OPU": "МНУ OPU", "OPU PRESS": "ДАВЛ. МНУ", "AIR TANK": "ВОЗД-СБ.", "BRG CW / SUMP": "ОХЛ. ПОДШ. / ДРЕН. КОЛОДЕЦ",
    "DRAIN 1": "ДРЕН. 1", "DRAIN 2": "ДРЕН. 2", "DRAIN RUN": "ДРЕН. НАС.", "500kV GIS / MOTOR-GEN": "КРУЭ 500 kV / ДВИГ.-ГЕН.", "GEN FREQ": "ЧАСТ. ГЕН.", "ACTIVE P": "АКТ. МОЩН",
    "PROTECTION / PERMISSIVE BYPASS (10)": "ВЫВОД ЗАЩИТ / БЛОКИРОВОК (10)", "OVERSPEED TRIP": "ОТКЛ: РАЗГОН", "SPEED > 135% (486rpm)": "ОБОР. > 135% (486 rpm)", "HAMMER / SURGE PROT": "ЗАЩ. ОТ ГИДРОУДАРА", "SURGE > ±15 m BLOCK": "УР. > ±15 m: ЗАПРЕТ", "INLET VALVE EQUALIZE": "ВЫРАВН. ПТЗ",
    "IV OPENS AFTER BYP": "ПТЗ ПОСЛЕ БАЙПАСА", "WATER DEPRESS AIR": "ОТЖАТИЕ ВОДЫ", "AIR DONE BEFORE PUMP": "ОТЖАТИЕ ДО ПУСКА", "BEARING HI TEMP TRIP": "ОТКЛ: Т ПОДШ. В", "THRUST BRG > 85℃": "ПОДПЯТНИК > 85℃", "LOW OIL PRESS STOP": "СТОП: ДАВЛ. МАСЛА Н",
    "LOW AIR START BLOCK": "ЗАПРЕТ ПУСКА: ВОЗДУХ Н", "AIR TANK < 0.50 MPa": "ВОЗД-СБ. < 0.50 MPa", "SYNC / PHASE PROT": "ЗАЩ. СИНХР. / ФАЗЫ", "ROTATION & PHASE": "ВРАЩЕНИЕ И ФАЗА", "CAVITATION / ROUGH": "КАВИТ. / НЕСПОК. ЗОНА", "VIBRATION HI TRIP": "ОТКЛ: ВИБРАЦИЯ В",
    "SUMP FLOOD PROT": "ЗАЩ. ОТ ЗАТОПЛ.", "PIT > 90% STOP": "КОЛОДЕЦ > 90%: СТОП", "FREE SELECT REC": "САМОПИСЕЦ (ВЫБОР)", "PUMP EFF / ENERGY": "КПД НАС. / ЭНЕРГИЯ", "ROUND TRIP": "КПД ЦИКЛА", "PUMP TOT": "НАС. ВСЕГО",
    "ITEM": "ПОЗ.", "EQUIPMENT TROUBLE LOG": "ЖУРНАЛ НЕИСПРАВНОСТЕЙ", "FIELD EQUIPMENT TROUBLE LOG": "ЖУРНАЛ НЕИСПРАВНОСТЕЙ", "FORM NO.6": "ФОРМА №6", "CREW:": "СМЕНА:", "OKUTATARAGI CREW": "СМЕНА ОКУТАТАРАГИ",
    "COMPRESSOR CMP": "КОМПРЕССОР CMP", "PUMP STARTER SFC": "ПУСК. УСТР. SFC", "EXCITER DFIM": "ВОЗБУДИТЕЛЬ DFIM", "BRG CW PUMP": "НАСОС ОХЛ. ПОДШ.", "DRAIN SUMP": "ДРЕН. КОЛОДЕЦ", "INLET VALVE DRIVE": "ПРИВОД ПТЗ",
    "THRUST BRG": "ПОДПЯТНИК", "EXCITER AVR": "ВОЗБУДИТЕЛЬ АРВ", "PROFIT & LOSS": "ПРИБЫЛИ И УБЫТКИ", "PUMP PWR": "ЭН. НАС.", "UPKEEP": "СОДЕРЖ.", "PRICE BY TIME": "ЦЕНА ПО ВРЕМЕНИ",
    "PRICE": "ЦЕНА", "PEAK": "ПИК", "NIGHT": "НОЧЬ", "TARIFF": "ТАРИФ", "EXCH MW": "ОБМЕН MW", "PROFIT": "ПРИБЫЛЬ",
    "LOG FLUX": "ЛОГ. ПОТОК", "SKALA": "СКАЛА", "CORE / NUCLEAR INSTRUMENTATION": "АКТИВНАЯ ЗОНА / НФК", "FEEDWATER / TURBINE": "ПИТАТЕЛЬНАЯ ВОДА / ТУРБИНА", "CORE CARTOGRAM": "КАРТОГРАММА АЗ", "Difficulty": "Сложность"
  };
  var KEYS = Object.keys(PH).sort(function (a, b) { return b.length - a.length; });
  var cache = Object.create(null);
  function wordRu(w) {
    var up = w.toUpperCase(), r = W[up];
    if (r == null) return null;
    if (w === up) return r;
    return r.charAt(0) + r.slice(1).toLowerCase();   // 小文字まじりの英語(説明の文)は、頭だけ大文字に
  }
  function tr(t) {
    if (t in cache) return cache[t];
    var s = String(t), hit = false, up = s.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(EX2, s)) { cache[t] = EX2[s]; return EX2[s]; }
    if (EX[up] != null && s === up) { cache[t] = EX[up]; return EX[up]; }
    if (PH[s] != null) { cache[t] = PH[s]; return PH[s]; }
    if (PH[up] != null && s === up) { cache[t] = PH[up]; return PH[up]; }
    // 言い回し(単語の境目でだけ)
    KEYS.forEach(function (k) {
      if (k.length < 4 && k.indexOf(" ") < 0) return;   // 短い 1 語は単語の表で
      var re = new RegExp("(^|[^A-Za-z])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![A-Za-z])", "g");
      if (re.test(s)) { hit = true; s = s.replace(re, function (m, p) { return p + PH[k]; }); }
    });
    // ソ連の盤の呼び名がある番号: 主循環ポンプ MCP-1 → ГЦН-1、汽水分離器 DS-1 → БС-1(барабан-сепаратор)、No.1-2 → №1-2
    s = s.replace(/\bMCP-(\d)/g, function (m0, d) { hit = true; return "ГЦН-" + d; }).replace(/\bDS-(\d)/g, function (m0, d) { hit = true; return "БС-" + d; }).replace(/\bN[Oo]\.(\d)/g, function (m0, d) { hit = true; return "№" + d; });
    // 単語(記号のついた番号 LIC-101・FWP-A などは英字のまま)
    s = s.replace(/[A-Za-z][A-Za-z']*/g, function (w, i, all) {
      var prev = all.charAt(i - 1), next = all.charAt(i + w.length);
      if (prev === "-" || next === "-" && /[A-Z0-9]/.test(all.charAt(i + w.length + 1))) return w;   // 番号の一部
      if (/[a-z]/.test(w) && (prev === "/" || /\d\s?$/.test(all.slice(0, i)))) return w;   // 単位(MW/min・30 s など)
      var r = wordRu(w); if (r == null) return w;
      hit = true; return r;
    });
    s = s.replace(/\s{2,}/g, " ").trim();
    var out = hit ? s : null;
    cache[t] = out; return out;
  }
  // 決まった訳だけ(単語ごとの置き換えをしない)。js/i18n-en-tabs.js が使う
  function exact(t) { var up = String(t).toUpperCase(), s = String(t); var r = Object.prototype.hasOwnProperty.call(EX2, s) ? EX2[s] : PH[s] != null ? PH[s] : s !== up ? null : EX[up] != null ? EX[up] : PH[up] != null ? PH[up] : /^[A-Z]+$/.test(s) ? wordRu(s) : null; if (r != null) rev[r] = t; return r; }
  window.PPS_RU = { _tr: tr, exact: exact };
  window.PPS_ru = function (t) { return t == null ? null : tr(t); };
  // ロシア語 → 英語(js/lang-lock.js がボタンの幅を日本語・英語で測るため)。置き換えた時に覚える
  var rev = Object.create(null);
  window.PPS_RU_REV = new Proxy(rev, { get: function (o, k) { return o[k]; } });
  var tr0 = tr;
  tr = function (t) { var r = tr0(t); if (r != null) rev[r] = t; return r; };
})();

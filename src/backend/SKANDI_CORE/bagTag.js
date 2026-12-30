// /src/backend/SKANDI_CORE/bagTag.js
// SKANDI ZPL Industrial Baggage Tag Renderer
// Target: Zebra ZT411 (300 DPI / 12 dpmm, 2.125" x 21" AIR-SLFTAG21RL-SS)
// Feed: Claim-Check-first (^PON) with side-notch media tracking (^MNW) & Direct Thermal (^MTD)

const ACCOUNTING_PREFIX_TO_IATA = Object.freeze({
  // Nordic & Baltic
  "047": "TP", "053": "EI", "057": "AF", "074": "KL", "075": "IB", "082": "SN", "085": "4Y", "101": "EN", "104": "EW", "105": "AY", "108": "FI", "115": "JU", "117": "SK", "125": "BA", "146": "XK", "172": "CV", "220": "LH", "235": "TK", "257": "OS", "281": "RO", "282": "TP", "328": "DY", "374": "AP", "390": "A3", "419": "XZ", "555": "SU", "623": "FB", "643": "KM", "657": "BT", "685": "D8", "724": "LX", "755": "UX", "767": "WF", "821": "NO", "831": "OU", "889": "RC", "932": "VS", "996": "UX",
  "021": "V3", "030": "VY", "048": "CY", "050": "OA", "064": "OK", "080": "LO", "169": "HR", "216": "N4", "262": "U6", "276": "TF", "284": "W6", "298": "UT", "316": "5N", "331": "S4", "356": "C8", "362": "7R", "409": "YM", "460": "EB", "467": "T3", "474": "NT", "475": "0B", "476": "Y7", "551": "YU", "558": "5O", "566": "PS", "572": "9U", "606": "A9", "615": "QY", "624": "PC", "628": "B2", "630": "DK", "631": "GL", "694": "YW", "701": "WF", "703": "NO", "712": "V7", "716": "MB", "771": "J2", "881": "DE", "936": "D0", "944": "WH", "949": "LS",
   // North & Latin America
  "001": "AA", "006": "DL", "014": "AC", "016": "UA", "023": "FX", "027": "AS", "036": "Y4", "044": "AR", "045": "LA", "106": "BW", "127": "G3", "134": "AV", "139": "AM", "173": "HA", "230": "CM", "279": "B6", "292": "WG", "369": "5Y", "422": "F9", "427": "TX", "487": "NK", "489": "W8", "526": "WN", "577": "AD", "605": "H2", "649": "TS", "796": "ZP", "832": "GB", "838": "WS", "845": "P5", "930": "OB",
  "032": "9V", "035": "VB", "038": "PU", "041": "M6", "042": "RG", "062": "8I", "095": "V0", "111": "UP", "119": "5U", "133": "LR", "136": "CU", "145": "L4", "156": "2I", "163": "3S", "178": "9H", "187": "PB", "192": "PY", "194": "P0", "201": "JM", "202": "TA", "209": "AG", "210": "4M", "225": "7I", "242": "3M", "246": "PD", "252": "LP", "266": "7F", "268": "G4", "288": "9R", "290": "B0", "302": "OO", "317": "5T", "330": "SY", "345": "NC", "352": "4C", "378": "KX", "382": "T7", "403": "PO", "406": "5X", "453": "WS", "454": "DM", "462": "MX", "468": "MO", "472": "XL", "495": "F8", "510": "LI", "518": "4T", "530": "T0", "535": "VE", "549": "M3", "560": "A8", "562": "8P", "568": "Q4", "575": "6Y", "596": "4O", "610": "YV", "629": "MI", "638": "9K", "650": "OY", "679": "YX", "698": "9E", "704": "4G", "711": "3P", "717": "R7", "727": "7C", "729": "9S", "736": "JJ", "741": "JA", "745": "V2", "746": "2A", "763": "9M", "765": "5K", "775": "4B", "777": "W4", "790": "K8", "810": "M6", "828": "8E", "836": "7H", "839": "2T", "851": "9W", "855": "A7", "865": "M7", "867": "8T", "871": "6R", "886": "8V", "901": "Q6", "906": "5L", "919": "9X", "923": "6I", "948": "4W", "957": "JJ", "967": "4Q", "976": "2D", "989": "3F",
   // Middle East, Africa, Asia & Oceania
  "061": "HM", "063": "SB", "065": "SV", "071": "ET", "072": "GF", "076": "ME", "077": "MS", "079": "PR", "081": "QF", "083": "SA", "086": "NZ", "087": "DT", "096": "IR", "098": "AI", "112": "CK", "114": "LY", "124": "AH", "126": "GA", "131": "JL", "135": "VT", "141": "FZ", "147": "AT", "157": "QR", "160": "CX", "176": "EK", "180": "KE", "188": "K6", "190": "TY", "197": "TC", "203": "5J", "205": "NH", "214": "PK", "217": "TG", "218": "NF", "226": "2J", "229": "KU", "232": "MH", "238": "IZ", "239": "MK", "244": "TN", "258": "MD", "260": "FJ", "289": "OM", "297": "CI", "312": "6E", "324": "SC", "381": "SM", "394": "AW", "465": "KC", "479": "ZH", "512": "RJ", "514": "G9", "599": "8M", "603": "UL", "607": "EY", "618": "SQ", "636": "BP", "656": "PX", "668": "TR", "672": "BI", "675": "NX", "695": "BR", "700": "5C", "706": "KQ", "725": "W3", "730": "GT", "731": "MF", "738": "VN", "749": "4Z", "760": "UU", "774": "FM", "781": "MU", "784": "CZ", "795": "VA", "803": "AE", "807": "AK", "831": "MM", "843": "D7", "847": "RX", "876": "3U", "880": "HU", "898": "JD", "900": "F3", "910": "WY", "933": "KZ", "970": "M0", "978": "VJ", "988": "OZ", "997": "BG", "999": "CA",
  "028": "K2", "033": "7V", "037": "US", "040": "6H", "058": "IC", "060": "HY", "067": "TM", "068": "QF", "070": "RB", "073": "IA", "078": "9W", "090": "IT", "093": "8Q", "094": "R3", "107": "3K", "110": "4X", "118": "S2", "121": "UB", "123": "PX", "128": "SG", "130": "LD", "132": "OD", "137": "V3", "140": "LI", "142": "PG", "144": "PG", "148": "LN", "149": "8U", "150": "OV", "152": "XY", "154": "OV", "162": "KQ", "164": "M8", "168": "BL", "170": "4D", "175": "J9", "181": "S7", "182": "7C", "183": "SW", "185": "WB", "189": "3L", "195": "V5", "196": "8L", "200": "W5", "204": "H9", "206": "Y9", "207": "EP", "211": "KN", "212": "T5", "215": "VR", "223": "6J", "224": "BC", "227": "7G", "228": "HD", "231": "RA", "234": "8B", "236": "BD", "241": "9I", "243": "IX", "247": "QH", "248": "QV", "250": "9N", "253": "NU", "254": "FW", "255": "JC", "263": "LJ", "264": "TW", "265": "ZE", "267": "BX", "269": "YP", "270": "RS", "271": "RF", "272": "K4", "274": "2C", "278": "D9", "280": "H7", "285": "C5", "286": "Y8", "287": "O3", "288": "9C", "291": "GS", "294": "8L", "295": "PN", "296": "HO", "299": "GJ", "300": "TV", "301": "NS", "303": "FU", "304": "AQ", "305": "GX", "306": "UQ", "307": "RY", "308": "DR", "309": "9H", "310": "CN", "311": "JD", "313": "G5", "314": "EU", "315": "DZ", "318": "A6", "319": "Y8", "320": "QW", "321": "8Y", "322": "KY", "323": "JR", "325": "BK", "326": "9C", "327": "OQ", "329": "NS", "332": "FE", "333": "B7", "334": "IT", "335": "JX", "336": "GE", "337": "0B", "338": "H8", "339": "Z2", "340": "DG", "341": "2P", "342": "M8", "343": "RW", "344": "QG", "346": "JT", "347": "ID", "348": "IW", "349": "SJ", "350": "IN", "351": "QZ", "353": "XT", "354": "IL", "355": "MV", "357": "QN", "358": "8G", "359": "I8", "360": "DD", "361": "FD", "363": "XJ", "364": "SL", "365": "VZ", "366": "WE", "367": "K6", "368": "LQ", "370": "KR", "371": "QD", "372": "ZA", "373": "8M", "375": "UB", "376": "K7", "377": "YH", "379": "YJ", "380": "8M", "383": "K9", "384": "TR", "385": "3K", "386": "VF", "387": "MI", "388": "AK", "389": "D7", "391": "MH", "392": "FY", "393": "OD", "395": "BI", "396": "NX", "397": "M0", "398": "OM", "399": "HZ", "400": "U4", "401": "9N", "402": "H9", "404": "YT", "405": "U8", "407": "Z9", "408": "SZ", "410": "7J", "411": "4J", "412": "B9", "413": "QB", "414": "I3", "415": "VR", "416": "HH", "417": "NV", "418": "W5", "420": "EP", "421": "Y9", "423": "B9", "424": "IV", "425": "SR", "426": "R2", "428": "C0", "429": "E5", "430": "NP", "431": "UJ", "432": "NE", "433": "FT", "434": "E5", "435": "9P", "436": "3O", "437": "G9", "438": "E5", "439": "TU", "440": "BJ", "441": "UG", "442": "AH", "443": "SF", "444": "8U", "445": "LN", "446": "YL", "447": "M4", "448": "B8", "449": "MS", "450": "SM", "451": "NE", "452": "UJ", "455": "NP", "456": "FT", "457": "R5", "458": "J9", "459": "KU", "461": "GF", "463": "WY", "464": "OV", "466": "QR", "469": "EK", "470": "FZ", "471": "EY", "473": "F3", "477": "XY", "478": "SV", "480": "RJ", "481": "ME", "482": "RB", "483": "IA", "484": "3L", "485": "G9", "486": "E5", "488": "9P", "490": "3O", "491": "TU", "492": "BJ", "493": "UG", "494": "AH", "496": "SF", "497": "8U", "498": "LN", "499": "YL", "500": "ET", "501": "KQ", "502": "PW", "503": "TC", "504": "UR", "505": "WB", "506": "J2", "507": "HM", "508": "MK", "509": "UU", "511": "MD", "513": "TM", "515": "BP", "516": "SW", "517": "SA", "519": "FA", "520": "MN", "521": "JE", "522": "4Z", "523": "DT", "524": "HC", "525": "HF", "527": "2J", "528": "ET", "529": "KP", "531": "W3", "532": "P4", "533": "Q5", "534": "VM", "536": "AW", "537": "5Z", "538": "3W", "539": "E8", "540": "I7", "541": "K3", "542": "L5", "543": "N2", "544": "O5", "545": "P2", "546": "Q2", "547": "R6", "548": "S5", "550": "T2", "552": "U2", "553": "V4", "554": "W2", "556": "X2", "557": "Y2", "559": "Z3", "561": "2B", "563": "3B", "564": "4A", "565": "5A", "567": "6A", "569": "7A", "570": "8A", "571": "9A", "573": "2E", "574": "3E", "576": "4E", "578": "5E", "579": "6B", "581": "7B", "582": "8C", "583": "9B", "584": "2F", "585": "3G", "586": "4H", "587": "5G", "588": "6C", "589": "7D", "590": "8D", "591": "9D", "592": "2G", "593": "3H", "594": "4I", "595": "5H", "597": "6D", "598": "7E", "600": "8F", "601": "9F", "602": "2H", "604": "3I", "608": "4K", "609": "5I", "611": "6F", "612": "7K", "613": "8H", "614": "9G", "616": "2K", "617": "3J", "619": "4L", "620": "5M", "621": "6G", "622": "7L", "625": "8J", "626": "9J", "627": "2L", "632": "3N", "633": "4N", "634": "5P", "635": "6K", "637": "7M", "639": "8K", "640": "9L", "641": "2M", "642": "3Q", "644": "4P", "645": "5Q", "646": "6L", "647": "7N", "648": "8N", "651": "9O", "652": "2N", "653": "3R", "654": "4R", "655": "5R", "658": "6M", "659": "7O", "660": "8O", "661": "9Q", "662": "2O", "663": "3T", "664": "4S", "665": "5S", "666": "6N", "667": "7P", "669": "8R", "670": "9T", "671": "2Q", "673": "3U", "674": "4U", "676": "5U", "677": "6O", "678": "7Q", "680": "8S", "681": "9U", "682": "2R", "683": "3V", "684": "4V", "686": "5V", "687": "6P", "688": "7S", "689": "8T", "690": "9V", "691": "2S", "692": "3X", "693": "4Y", "696": "5W", "697": "6Q", "699": "7T", "702": "8W", "705": "9X", "707": "2U", "708": "3Y", "709": "4Z", "710": "5Y", "713": "6S", "714": "7U", "715": "8X", "718": "9Y", "719": "2V", "720": "3Z", "721": "5Z", "722": "6T", "723": "7W", "726": "8Z", "728": "9Z", "732": "2W", "733": "6U", "734": "7X", "735": "2X", "737": "6V", "739": "7Y", "740": "2Y", "742": "6W", "743": "7Z", "744": "2Z", "747": "6X", "748": "6Z", "750": "JQ", "751": "TL", "752": "QF", "753": "VA", "754": "ZL", "756": "QQ", "757": "XR", "758": "FC", "759": "SH", "761": "CG", "762": "ON", "764": "IE", "766": "NF", "768": "SB", "769": "TY", "770": "VT", "772": "TN", "773": "FJ", "776": "PX", "778": "NZ", "779": "3M", "780": "ZK", "782": "2W", "783": "8G", "785": "9F", "786": "CC", "787": "FS", "788": "GC", "789": "HC", "791": "IC", "792": "JC", "793": "KC", "794": "LC", "797": "MC", "798": "NC", "799": "OC", "800": "PC", "801": "QC", "802": "RC", "804": "SC", "805": "TC", "806": "UC", "808": "VC", "809": "WC", "811": "XC", "812": "YC", "813": "ZC", "814": "AD", "815": "BD", "816": "CD", "817": "DD", "818": "ED", "819": "FD", "820": "GD", "822": "HD", "823": "ID", "824": "JD", "825": "KD", "826": "LD", "827": "MD", "829": "ND", "830": "OD", "833": "PD", "834": "QD", "835": "RD", "837": "SD", "840": "TD", "841": "UD", "842": "VD", "844": "WD", "846": "XD", "848": "YD", "849": "ZD", "850": "AE", "852": "BE", "853": "CE", "854": "DE", "856": "EE", "857": "FE", "858": "GE", "859": "HE", "860": "IE", "861": "JE", "862": "KE", "863": "LE", "864": "ME", "866": "NE", "868": "OE", "869": "PE", "870": "QE", "872": "RE", "873": "SE", "874": "TE", "875": "UE", "877": "VE", "878": "WE", "879": "XE", "882": "YE", "883": "ZE", "884": "AF", "885": "BF", "887": "CF", "888": "DF", "890": "EF", "891": "FF", "892": "GF", "893": "HF", "894": "IF", "895": "JF", "896": "KF", "897": "LF", "899": "MF", "902": "NF", "903": "OF", "904": "PF", "905": "QF", "907": "RF", "908": "SF", "909": "TF", "911": "UF", "912": "VF", "913": "WF", "914": "XF", "915": "YF", "916": "ZF", "917": "AG", "918": "BG", "920": "CG", "921": "DG", "922": "EG", "924": "FG", "925": "GG", "926": "HG", "927": "IG", "928": "JG", "929": "KG", "931": "LG", "934": "MG", "935": "NG", "937": "OG", "938": "PG", "939": "QG", "940": "RG", "941": "SG", "943": "TG", "945": "UG", "946": "VG", "947": "WG", "950": "XG", "951": "YG", "952": "ZG", "953": "AH", "954": "BH", "955": "CH", "956": "DH", "958": "EH", "959": "FH", "960": "GH", "961": "HH", "962": "IH", "963": "JH", "964": "KH", "965": "LH", "966": "MH", "968": "NH", "969": "OH", "971": "PH", "972": "QH", "973": "RH", "974": "SH", "975": "TH", "977": "UH", "979": "VH", "980": "WH", "981": "XH", "982": "YH", "983": "ZH", "984": "AI", "985": "BI", "986": "CI", "987": "DI", "990": "EI", "991": "FI", "992": "GI", "993": "HI", "994": "II", "995": "JI"

});

// Stock geometry (300 DPI, 21.0" = 6300 dots, Claim Check exits first via ^PON):
//   0..225        : Claim Check outer legal-text keep-out margin
//   235..730      : Passenger Claim Check print zone (inverted ^A0I / ^B2I inside ^FB)
//   820..1240     : Upper Ladder I2of5 + quiet zones (clear of 1350..1632 Dry Zone 1)
//   1350..1632    : SELF TAG Dry Zone 1 (pre-printed uncoated adhesive - NO thermal print)
//   1660..3160    : Main Routing Stack (up to 3 legs: Final TO -> VIA -> VIA + conditional PRIORITY)
//   3210..3506    : SELF TAG Dry Zone 2 (pre-printed uncoated adhesive - NO thermal print)
//   3540..4890    : Lower Barcodes & Ramp Summary (clear of 4950..5738 Red Alignment Box)
//   4950..5738    : Pre-printed Red Alignment Box ("ALIGN END OF BAG TAG...") - NO thermal print
//   5760..6300    : 3x Tear-Off BRS / Bingo Stubs (0.60" each)

const TEMPLATE = `^XA
^CI28
^MMT
^MNW
^MTD
^PW638
^LL6300
^LH0,0
^LS0
^PON

^FX ===================================================================
^FX 1. CLAIM CHECK ZONE (Y=235..730; leaves Y=0..225 clear for legal text)
^FX ===================================================================
^FO40,235^A0I,40,40^FB558,1,0,C^FD{{licensePlateFormatted}}^FS
^BY3,2.5,110
^FO160,290^B2I,110,N,N,N^FD{{licensePlate}}^FS

^FO40,425^GB558,3,3^FS
^FO45,442^A@I,24,26,E:DIN.FNT^FB120,1,0,R^FD{{seg1_date}}^FS
^FO185,442^A@I,24,26,E:DIN.FNT^FB110,1,0,L^FD{{seg1_carrier}}{{seg1_flightNum}}^FS
^FO310,442^A@I,24,26,E:DIN.FNT^FB285,1,0,L^FD{{seg1_label}} {{seg1_destination}} {{seg1_cityName}}^FS

^FO45,478^A@I,24,26,E:DIN.FNT^FB120,1,0,R^FD{{seg2_date}}^FS
^FO185,478^A@I,24,26,E:DIN.FNT^FB110,1,0,L^FD{{seg2_carrier}}{{seg2_flightNum}}^FS
^FO310,478^A@I,24,26,E:DIN.FNT^FB285,1,0,L^FD{{seg2_label}} {{seg2_destination}} {{seg2_cityName}}^FS

^FO45,514^A@I,24,26,E:DIN.FNT^FB120,1,0,R^FD{{seg3_date}}^FS
^FO185,514^A@I,24,26,E:DIN.FNT^FB110,1,0,L^FD{{seg3_carrier}}{{seg3_flightNum}}^FS
^FO310,514^A@I,24,26,E:DIN.FNT^FB285,1,0,L^FD{{seg3_label}} {{seg3_destination}} {{seg3_cityName}}^FS

^FO40,552^GB558,3,3^FS
^FO45,568^A@I,24,26,E:DIN.FNT^FB260,1,0,L^FD{{pnrLocator}}  {{bagSummary}}^FS
^FO315,568^A@I,24,26,E:DIN.FNT^FB280,1,0,R^FD{{lastName}}/{{firstName}} {{shortDate}}^FS
^FO45,604^A@I,22,24,E:DIN.FNT^FB550,1,0,C^FDALTEA / SKANDI  -  {{airlineName}}^FS
^FO40,735^GB558,4,4^FS

^FX ===================================================================
^FX 2. UPPER LADDER BARCODE (Y=820..1280; clears Dry Zone 1 at 1350)
^FX ===================================================================
^BY4,2.5,340
^FO150,835^B2R,340,N,N,N^FD{{licensePlate}}^FS
^CFA,26
^FO535,885^FWR^FD{{carrierTagNumber}}^FS
^FO65,885^FWB^FD{{licensePlateFormatted}}^FS
^FWN

^FX --- SELF TAG DRY ZONE 1 (Y=1350..1632): DO NOT PRINT ---

^FX ===================================================================
^FX 3. MAIN ROUTING STACK (Y=1660..3160; clears Dry Zone 2 at 3210)
^FX ===================================================================
^FO40,1665^A@N,28,32,E:DIN.FNT^FDSEQ: {{sequenceNumber}}  /  CLASS: {{cabinClass}}  /  PNR: {{pnrLocator}}^FS
^FO40,1705^A@N,30,34,E:DIN.FNT^FD{{lastName}} / {{firstName}} {{title}}   {{bagSummary}}^FS
{{priorityBlock}}
^FO40,1880^GB558,4,4^FS

^FX Leg A (Final Destination - TO)
^FO45,1900^A0N,38,38^FD{{seg1_label}}: {{seg1_cityName}}^FS
^FO40,1945^A0N,190,190^FB558,1,0,C^FD{{seg1_destination}}^FS
^FO40,2145^A0N,56,56^FB558,1,0,C^FD{{seg1_carrier}} {{seg1_flightNum}}   {{seg1_date}}^FS
^FO40,2215^GB558,5,5^FS

^FX Leg B (Connection - VIA)
^FO45,2235^A0N,34,34^FD{{seg2_label}}: {{seg2_cityName}}^FS
^FO40,2275^A0N,150,150^FB558,1,0,C^FD{{seg2_destination}}^FS
^FO40,2435^A0N,48,48^FB558,1,0,C^FD{{seg2_carrier}} {{seg2_flightNum}}   {{seg2_date}}^FS
^FO40,2495^GB558,4,4^FS

^FX Leg C (First / Earlier Connection - VIA)
^FO45,2515^A0N,32,32^FD{{seg3_label}}: {{seg3_cityName}}^FS
^FO40,2555^A0N,135,135^FB558,1,0,C^FD{{seg3_destination}}^FS
^FO40,2700^A0N,44,44^FB558,1,0,C^FD{{seg3_carrier}} {{seg3_flightNum}}   {{seg3_date}}^FS
^FO40,2755^GB558,4,4^FS

^FO40,2785^A@N,28,32,E:DIN.FNT^FDLIC: {{licensePlateFormatted}}  ({{carrierTagNumber}})^FS
^FO40,2830^A@N,26,30,E:DIN.FNT^FDORIGIN: {{originCode}}  DEP: {{shortDate}}  DOC: {{documentNumber}}^FS

^FX --- SELF TAG DRY ZONE 2 (Y=3210..3506): DO NOT PRINT ---

^FX ===================================================================
^FX 4. LOWER BARCODE & RAMP ZONE (Y=3540..4890; clears Red Box at 4950)
^FX ===================================================================
^FO40,3545^A0N,36,36^FB558,1,0,C^FD{{carrierTagNumber}}   /   {{licensePlateFormatted}}^FS
^BY5,2.5,310
^FO98,3600^B2N,310,Y,N,N^FD{{licensePlate}}^FS

^BY4,2.5,290
^FO150,3985^B2R,290,N,N,N^FD{{licensePlate}}^FS
^CFA,26
^FO535,4030^FWR^FD{{carrierTagNumber}}^FS
^FO65,4030^FWB^FD{{licensePlateFormatted}}^FS
^FWN

^FO40,4425^GB558,5,5^FS
^FO45,4445^A0N,115,115^FD{{seg1_destination}}^FS
^FO280,4455^A0N,42,42^FD{{seg1_carrier}} {{seg1_flightNum}}^FS
^FO280,4505^A0N,30,30^FD{{seg2_destination ? seg2_label + " " + seg2_destination : ""}}^FS
^FO45,4585^A@N,28,32,E:DIN.FNT^FD{{lastName}}/{{firstName}}  PNR: {{pnrLocator}}  SEQ: {{sequenceNumber}}^FS

^FX --- RED ALIGNMENT BOX (Y=4950..5738): DO NOT PRINT ---

^FX ===================================================================
^FX 5. TEAR-OFF BRS / BINGO STUBS (Y=5760..6300)
^FX ===================================================================
^FO0,5760^GB638,3,3^FS
^FO30,5772^A0N,24,24^FDBRS 1  {{seg3_carrier}}{{seg3_flightNum}} {{seg3_destination}}  {{seg3_date}}^FS
^BY2,2.5,78
^FO130,5805^B2N,78,N,N,N^FD{{licensePlate}}^FS
^FO430,5835^A0N,24,24^FD{{lastNameShort}}^FS

^FO0,5940^GB638,3,3^FS
^FO30,5952^A0N,24,24^FDBRS 2  {{seg2_carrier}}{{seg2_flightNum}} {{seg2_destination}}  {{seg2_date}}^FS
^BY2,2.5,78
^FO130,5985^B2N,78,N,N,N^FD{{licensePlate}}^FS
^FO430,6015^A0N,24,24^FD{{lastNameShort}}^FS

^FO0,6120^GB638,3,3^FS
^FO30,6132^A0N,24,24^FDBRS 3  {{seg1_carrier}}{{seg1_flightNum}} {{seg1_destination}}  {{seg1_date}}^FS
^BY2,2.5,78
^FO130,6165^B2N,78,Y,N,N^FD{{licensePlate}}^FS
^XZ`;

const PRIORITY_BLOCK = `^FO40,1755^GB558,105,6^FS
^FO40,1772^A0N,72,72^FB558,1,0,C^FDPRIORITY^FS`;

const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v, n = 100) =>
  String(v ?? "")
    .replace(/[\^~\x00-\x1F\x7F]/g, " ")
    .trim()
    .slice(0, n)
    .toUpperCase();

function dateDisplay(value) {
  const s = text(value, 40);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s;
  const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  return `${m[3]}${months[Math.max(0, Math.min(11, Number(m[2]) - 1))]}`;
}

function parseCarrierAndFlight(rawFlight, fallbackCarrier = "") {
  const cleaned = text(rawFlight, 24).replace(/\s+/g, "");
  const match = cleaned.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])([A-Z]?\d+[A-Z]?)$/);
  if (match) {
    return { carrier: match[1], flightNum: match[2] };
  }
  const fb = text(fallbackCarrier, 4).replace(/[^A-Z0-9]/g, "");
  if (fb && cleaned.startsWith(fb)) {
    return { carrier: fb, flightNum: cleaned.slice(fb.length).replace(/^\/+/, "") };
  }
  return { carrier: fb, flightNum: cleaned.replace(/^\/+/, "") };
}

function formatWeight(rawWeight) {
  if (rawWeight === null || rawWeight === undefined || rawWeight === "") return "";
  const cleaned = text(rawWeight, 20).replace(/KG$/i, "").trim();
  return cleaned ? `${cleaned}KG` : "";
}

function normalizeLicensePlate(rawPlate, fallbackCarrier = "SK") {
  const digits = String(rawPlate ?? "").replace(/\D/g, "");
  if (!/^\d{10}$/.test(digits)) {
    throw new Error("BAGGAGE_LICENSE_PLATE_10_DIGITS_REQUIRED");
  }
  const tagType = digits.slice(0, 1);
  const accountingCode = digits.slice(1, 4);
  const serialNumber = digits.slice(4, 10);
  const fb = text(fallbackCarrier, 4).replace(/[^A-Z0-9]/g, "");
  const carrier =
    ACCOUNTING_PREFIX_TO_IATA[accountingCode] ||
    (fb.length === 2 || fb.length === 3 ? fb : accountingCode);

  return {
    licensePlate: digits,
    licensePlateFormatted: `${tagType} ${accountingCode} ${serialNumber}`,
    carrierTagNumber: `${carrier} ${serialNumber}`
  };
}

function isPriorityPassenger(passenger = {}, booking = {}) {
  const tier = text(
    passenger.priorityTier ||
    passenger.fareClass ||
    passenger.cabinClass ||
    booking.cabinClass ||
    "",
    20
  );
  return Boolean(
    passenger.isPriority ||
    passenger.rush ||
    passenger.crew ||
    ["F", "J", "C", "FIRST", "BUSINESS", "PRIORITY"].includes(tier)
  );
}

export function renderBagTag({
  booking = {},
  passenger = {},
  segments = [],
  documentNumber = "",
  licensePlate = "",
  airlineName = ""
} = {}) {
  const chronologicalFlights = arr(segments).slice(0, 3);
  const iataOrderedFlights = [...chronologicalFlights].reverse();

  const firstSegCarrier =
    chronologicalFlights[0]?.marketingCarrier?.iataCode ||
    chronologicalFlights[0]?.carrier ||
    airlineName ||
    booking.supplier ||
    "SK";

  const plate = normalizeLicensePlate(licensePlate, firstSegCarrier);
  const depDate = booking.departureDate || booking.departure_date || new Date().toISOString();
  const lastName = text(passenger.lastName || passenger.familyName || passenger.last_name || "PASSENGER", 40);
  const firstName = text(passenger.firstName || passenger.givenName || passenger.first_name || "", 30);
  const weightStr = formatWeight(passenger.baggageWeight ?? passenger.baggage_weight);
  const bagIndex = text(passenger.bagIndex || passenger.bag_index || "1", 4);
  const bagCount = text(passenger.baggageCount || passenger.baggage_count || "1", 4);
  const bagSummary = weightStr ? `${bagIndex}/${bagCount} ${weightStr}` : `${bagIndex}/${bagCount}`;
  const docNum = text(documentNumber || booking.document_number || "", 32);

  const values = {
    documentNumber: docNum,
    originCode: text(
      chronologicalFlights[0]?.origin?.iataCode ||
      chronologicalFlights[0]?.origin ||
      booking.origin ||
      "",
      8
    ),
    bagSummary,
    pnrLocator: text(
      booking.bookingReference ||
      booking.booking_reference ||
      booking.pnrLocator ||
      booking.pnr_locator ||
      docNum,
      20
    ),
    lastName,
    lastNameShort: lastName.slice(0, 12),
    firstName,
    title: text(passenger.title || "", 12),
    sequenceNumber: text(passenger.sequenceNumber || passenger.sequence_number || "", 12),
    cabinClass: text(passenger.cabinClass || passenger.cabin_class || "Y", 6),
    shortDate: dateDisplay(depDate),
    licensePlate: plate.licensePlate,
    licensePlateFormatted: plate.licensePlateFormatted,
    carrierTagNumber: plate.carrierTagNumber,
    airlineName: text(airlineName || booking.supplier || "SKANDI", 40),
    priorityBlock: isPriorityPassenger(passenger, booking) ? PRIORITY_BLOCK : ""
  };

  for (let i = 1; i <= 3; i++) {
    values[`seg${i}_destination`] = "";
    values[`seg${i}_date`] = "";
    values[`seg${i}_flightNum`] = "";
    values[`seg${i}_carrier`] = "";
    values[`seg${i}_cityName`] = "";
    values[`seg${i}_label`] = "";
  }

  iataOrderedFlights.forEach((seg, index) => {
    const segId = `seg${index + 1}`;
    const rawFlight = seg.marketingFlightNumber || seg.flightNumber || seg.flight_number || "";
    const explicitCarrier = text(
      seg.marketingCarrier?.iataCode || seg.carrier || seg.supplier_code || "",
      4
    );
    const parsed = parseCarrierAndFlight(rawFlight, explicitCarrier);
    const destCode = text(seg.destination?.iataCode || seg.destination || "", 8);
    const cityName = text(seg.destination?.cityName || destCode, 24);

    values[`${segId}_destination`] = destCode;
    values[`${segId}_date`] = dateDisplay(seg.departingAt || seg.departureDate || seg.start_date);
    values[`${segId}_flightNum`] = parsed.flightNum;
    values[`${segId}_carrier`] = parsed.carrier;
    values[`${segId}_cityName`] = cityName;
    values[`${segId}_label`] = index === 0 ? "TO" : "VIA";
  });

  if (iataOrderedFlights.length === 0 && booking.destination) {
    const destCode = text(booking.destination, 8);
    const parsed = parseCarrierAndFlight(booking.flightNumber || booking.flight_number || "");
    values.seg1_destination = destCode;
    values.seg1_date = dateDisplay(depDate);
    values.seg1_carrier = parsed.carrier;
    values.seg1_flightNum = parsed.flightNum;
    values.seg1_cityName = destCode;
    values.seg1_label = "TO";
  }

  let zpl = TEMPLATE;
  for (const [key, val] of Object.entries(values)) {
    zpl = zpl.split(`{{${key}}}`).join(val);
  }
  return zpl;
}

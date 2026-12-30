// /src/backend/SKANDI_CORE/bagTag.js
// SKANDI ZPL Industrial Baggage Tag Renderer
// Configured for Zebra ZT411 (300 DPI / 12 dpmm, 2.125" x 21", Claim Check Exits First)

const ACCOUNTING_PREFIX_TO_IATA = Object.freeze({
  // Nordic & Baltic
  "117": "SK", "105": "AY", "328": "DY", "685": "D8", "108": "FI", "657": "BT", "767": "WF", "889": "RC",
  // Europe
  "220": "LH", "125": "BA", "057": "AF", "074": "KL", "724": "LX", "257": "OS", "082": "SN",
  "075": "IB", "047": "TP", "053": "EI", "055": "AZ", "080": "LO", "390": "A3", "235": "TK",
  "881": "DE", "104": "EW", "165": "JP", "512": "RJ", "643": "KM",
  // North & Latin America
  "001": "AA", "006": "DL", "016": "UA", "027": "AS", "279": "B6", "014": "AC", "838": "WS",
  "139": "AM", "230": "CM", "134": "AV", "045": "LA", "127": "G3", "577": "AD",
  // Middle East, Africa, Asia & Oceania
  "176": "EK", "157": "QR", "607": "EY", "065": "SV", "910": "WY", "071": "ET", "147": "AT", "077": "MS",
  "618": "SQ", "160": "CX", "131": "JL", "205": "NH", "180": "KE", "988": "OZ", "217": "TG",
  "232": "MH", "126": "GA", "079": "PR", "738": "VN", "297": "CI", "695": "BR", "098": "AI",
  "999": "CA", "781": "MU", "784": "CZ", "880": "HU", "081": "QF", "086": "NZ"
});

const TEMPLATE = `^XA
^CI28
^MMT
^MNM
^MTT
^PW638
^LL6300
^LH0,0
^LS0
^POI

^FX ===================================================================
^FX 1. INVERTED TOP PASSENGER CLAIM CHECK (EXITS ZT411 FIRST)
^FX Note: All ^A@I / ^A0I fields use ^FB so inverted text stays inside X bounds
^FX ===================================================================
^FO0,235^GB30,370,30^FS
^FO608,235^GB30,370,30^FS
^FO40,245^GB558,3,3^FS

^FO40,35^A0I,44,44^FB558,1,0,C^FD{{licensePlateFormatted}}^FS
^BY3,2.5,125
^FO155,95^B2I,125,N,N,N^FD{{licensePlate}}^FS

^FX --- SEGMENT ROW A (Inverted) ---
^FO45,275^A@I,28,32,E:DIN.FNT^FB130,1,0,R^FD{{seg3_date}}^FS
^FO200,275^A@I,28,32,E:DIN.FNT^FB100,1,0,L^FD{{seg3_flightNum}}^FS
^FO305,275^A@I,28,32,E:DIN.FNT^FB90,1,0,L^FD{{seg3_carrier}}^FS
^FO410,275^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{seg3_destination}}^FS
^FO200,308^A@I,28,32,E:DIN.FNT^FB200,1,0,L^FD{{seg3_cityName}}^FS
^FO410,308^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{seg3_label}}^FS

^FX --- SEGMENT ROW B (Inverted) ---
^FO45,345^A@I,28,32,E:DIN.FNT^FB130,1,0,R^FD{{seg2_date}}^FS
^FO200,345^A@I,28,32,E:DIN.FNT^FB100,1,0,L^FD{{seg2_flightNum}}^FS
^FO305,345^A@I,28,32,E:DIN.FNT^FB90,1,0,L^FD{{seg2_carrier}}^FS
^FO410,345^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{seg2_destination}}^FS
^FO200,378^A@I,28,32,E:DIN.FNT^FB200,1,0,L^FD{{seg2_cityName}}^FS
^FO410,378^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{seg2_label}}^FS

^FX --- SEGMENT ROW C (Final Destination - Inverted) ---
^FO45,415^A@I,28,32,E:DIN.FNT^FB130,1,0,R^FD{{seg1_date}}^FS
^FO200,415^A@I,28,32,E:DIN.FNT^FB100,1,0,L^FD{{seg1_flightNum}}^FS
^FO305,415^A@I,28,32,E:DIN.FNT^FB90,1,0,L^FD{{seg1_carrier}}^FS
^FO410,415^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{seg1_destination}}^FS
^FO200,448^A@I,28,32,E:DIN.FNT^FB200,1,0,L^FD{{seg1_cityName}}^FS
^FO410,448^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{seg1_label}}^FS

^FX --- LOWER DIVIDER & METADATA (Inverted) ---
^FO40,488^GB558,3,3^FS
^FO150,498^A@I,28,32,E:DIN.FNT^FB90,1,0,L^FD{{bnNumber}}^FS
^FO250,498^A@I,32,32,E:DIN.FNT^FB40,1,0,L^FD{{bag_divider}}^FS
^FO300,498^A@I,28,32,E:DIN.FNT^FB100,1,0,L^FD{{baggageWeight}}^FS
^FO410,498^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{baggageCount}}^FS

^FO45,538^A@I,28,32,E:DIN.FNT^FB350,1,0,L^FD{{pnrLocator}}^FS
^FO410,538^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{lastName}}^FS

^FO45,575^A@I,28,32,E:DIN.FNT^FB170,1,0,L^FDALTEA^FS
^FO230,575^A@I,28,32,E:DIN.FNT^FB170,1,0,L^FDSKANDI^FS
^FO410,575^A@I,28,32,E:DIN.FNT^FB185,1,0,L^FD{{shortDate}}^FS

^FO45,615^A@I,26,26,E:DIN.FNT^FB550,1,0,L^FD{{airlineName}}^FS
^FO45,735^A@I,28,30,E:DIN.FNT^FB550,1,0,C^FDBAGGAGE IDENTIFICATION TAG^FS
^FO0,785^GB638,4,4^FS

^FX ===================================================================
^FX 2. UPPER BARCODE ZONE (LADDER + PICKET FENCE)
^FX ===================================================================
^BY5,2.5,380
^FO129,820^B2R,380,N,N,N^FD{{licensePlate}}^FS
^CFA,28
^FO540,870^FWR^FD{{carrierTagNumber}}^FS
^FO65,870^FWB^FD{{licensePlateFormatted}}^FS
^FWN

^FO0,1290^GB638,3,3^FS

^BY5,2.5,480
^FO98,1330^B2N,480,N,N,N^FD{{licensePlate}}^FS

^FX ===================================================================
^FX 3. SKANDI BRANDING & PRIORITY BANNER
^FX ===================================================================
^FO20,1850^GFA,2560,2560,40,:Z64:eJzt1T+OGzcUBvBvllhMABV0t2kC+ga6QaibKDdwuqQjgxQ5RvYIucHyCJsuXQikcRHAA3gRExuKX/RxJM1o48JNgBRmI2H0E/88vvcG+Dz+f8Pxk9jwc/tWnxHAF3gN4BWA3WvgewA3FzeSdWAcWIA7ZhhOGJg8+Rfgni/OkpNh1M9w3ZWj23mSEa5c3JYshnFkAvzVfLyHq6tjdGcX9wTDuCc5wS8uNF9GRscIBGYMrGdX1o7v/p5GwjcAD0y4ZZML/IMF24sbOBm5IMeLQ5hGVviyuITHo2PVdybFCZo/g+2F+2Zsg8IyaOtyt4RPWmIVF92aaT18ZnZNjhnugP10ZkZu0wyz5vOT4h7H1p12eeVs62Eez85U8B722iXAPluFz7bZJdPkxmuXAVvsPK0v3dk29JNfuQLY2sN8V33RPd7b55Pj4xKXBrgaFHhb5A7Mi8uLY5JToHxxBa4w2/pvF/iL1tJGwjS7ydUbRowcFgelhWN/0J0toXzMBV2jFgeYXT05M7uQVvl8kFMZheie4Mu+unJyXNwx/qf5Bia5t776MjS8cCYwzs5wns/XbTFyB6ycknM+h2H0FX5ybXusBMAe0LdzKaS0fy+ndaoO3Xzurpm1u+1O6Ve/YukJ7/J4AO6unWEKv/Kt/v9dd5ZeFQN37Ybuip5T62Z1CNsAX0174ZLywJFUIo/kY3dlfOGYlTXb7h7k+nyhn/raqXw9P9iGh2TILMdp5V6d3EE3/ZttYLoh852ax2QX96XCy+zZA350IQ6zG5k3i/v6GN4fmFRHJDZESHKuKv6btrjklD6OaQhP2Byvftdvsg6/9+nPw/Od0sIeHVWUZ0cGYuUc2brLqlC5iNAdG8bF7XUHart55K6nQndqu3/CLm0oqD4Yb+dgjdSVup65nNbtKpDTjdp90eHG9iMjfHeHtG7jb8jd/FrQInI6mzL8A+CeLk7lYVocWPXn2bkWQ8/wldN7SHuiehAMf5JTG+8NYlkXblUqn8d/Mv4BJnW4/Q==:6F1D^FS

^FO35,1960^GB568,100,6^FS
^FO35,1980^A0N,75,85^FB568,1,0,C^FDPRIORITY^FS

^FX ===================================================================
^FX 4. ROUTING & PASSENGER DETAILS (CLEARS SELF-TAG DRY ZONE 1 AT Y=2794-3090)
^FX ===================================================================
^FO0,2100^GB30,1450,30^FS
^FO608,2100^GB30,1450,30^FS

^FO45,2110^A@N,30,36,E:DIN.FNT^FDSEQ: {{sequenceNumber}}  /  CLASS: {{cabinClass}}^FS
^FO40,2155^A@N,30,36,E:DIN.FNT^FB558,1,0,C^FDPNR: {{pnrLocator}}   BN: {{bnNumber}}^FS
^FO45,2205^A@N,32,38,E:DIN.FNT^FD{{lastName}} / {{firstName}} {{title}}^FS
^FO45,2250^A@N,30,36,E:DIN.FNT^FDWT: {{baggageWeight}} / PCS: {{bagIndex}}-{{baggageCount}}^FS
^FO40,2290^GB558,3,3^FS

^FX Primary Top Block: Final Destination (TO)
^FO45,2315^A0N,42,42^FD{{seg1_label}}^FS
^FO40,2365^A0N,220,220^FB558,1,0,C^FD{{seg1_destination}}^FS
^FO40,2585^A0N,68,68^FB558,1,0,C^FD{{seg1_carrier}} {{seg1_flightNum}}^FS
^FO40,2670^GB558,6,6^FS

^FX Secondary Block Below Dry Zone 1: Connecting Airport (VIA)
^FO45,3120^A0N,42,42^FD{{seg2_label}}^FS
^FO40,3170^A0N,210,210^FB558,1,0,C^FD{{seg2_destination}}^FS
^FO40,3380^A0N,68,68^FB558,1,0,C^FD{{seg2_carrier}} {{seg2_flightNum}}^FS
^FO40,3465^GB558,6,6^FS

^FO40,3560^GB558,3,3^FS
^FO45,3585^A@N,36,36,E:DIN.FNT^FD{{lastName}} / {{firstName}} {{title}}^FS
^FO45,3645^A@N,56,56,E:DIN.FNT^FD{{seg1_destination}}^FS
^FO350,3645^A@N,56,56,E:DIN.FNT^FDSEQ:{{sequenceNumber}}^FS
^FO0,3720^GB638,4,4^FS

^FX ===================================================================
^FX 5. LOWER MAIN BARCODE ZONE (CLEARS SELF-TAG DRY ZONE 2 AT Y=4668-4950)
^FX ===================================================================
^BY5,2.5,420
^FO98,4960^B2N,420,N,N,N^FD{{licensePlate}}^FS

^BY4,2.5,300
^FO169,5420^B2R,300,N,N,N^FD{{licensePlate}}^FS
^FO0,5750^GB638,4,4^FS

^FX ===================================================================
^FX 6. REMOVABLE BINGO STUBS (3 x 0.625" AT TRAILING END)
^FX ===================================================================
^BY3,2.5,115
^FO155,5775^B2N,115,N,N,N^FD{{licensePlate}}^FS
^FO0,5915^GB638,3,3^FS

^BY3,2.5,115
^FO155,5940^B2N,115,N,N,N^FD{{licensePlate}}^FS
^FO0,6080^GB638,3,3^FS

^BY3,2.5,115
^FO155,6105^B2N,115,Y,N,N^FD{{licensePlate}}^FS
^XZ`;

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

function formatLicensePlate(rawPlate, fallbackCarrier = "SK") {
  const digits = String(rawPlate ?? "").replace(/\D/g, "").padStart(10, "0").slice(-10);
  const tagType = digits.slice(0, 1);
  const accountingCode = digits.slice(1, 4);
  const serialNumber = digits.slice(4, 10);
  const cleanFallback = text(fallbackCarrier, 3).replace(/[^A-Z0-9]/g, "");
  const carrier =
    ACCOUNTING_PREFIX_TO_IATA[accountingCode] ||
    (cleanFallback.length === 2 ? cleanFallback : "") ||
    accountingCode;
  return {
    licensePlate: digits,
    licensePlateFormatted: `${tagType} ${accountingCode} ${serialNumber}`,
    carrierTagNumber: `${carrier} ${serialNumber}`
  };
}

export function renderBagTag({
  booking = {},
  passenger = {},
  segments = [],
  documentNumber = "",
  licensePlate = "",
  airlineName = ""
} = {}) {
  // IATA Resolution 740 stacks segments bottom-up: Final Destination at top (seg1 = TO), connections below (VIA)
  const chronologicalFlights = arr(segments).slice(0, 3);
  const iataOrderedFlights = [...chronologicalFlights].reverse();

  const firstCarrierGuess =
    chronologicalFlights[0]?.marketingCarrier?.iataCode ||
    chronologicalFlights[0]?.carrier ||
    airlineName ||
    booking.supplier ||
    "SK";

  const plate = formatLicensePlate(licensePlate, firstCarrierGuess);
  const depDate = booking.departureDate || booking.departure_date || new Date().toISOString();

    const values = {
    bnNumber: text(passenger.bnNumber || passenger.sequenceNumber || passenger.sequence_number),
    baggageWeight: passenger.baggageWeight ? `${passenger.baggageWeight}KG` : "",
    baggageCount: text(passenger.baggageCount || "1", 10),
    bagIndex: text(passenger.bagIndex || "1", 10),
    bag_divider: passenger.baggageCount ? "/" : "",
    pnrLocator: text(
      booking.bookingReference ||
      booking.booking_reference ||
      booking.pnrLocator ||
      booking.pnr_locator ||
      documentNumber
    ),
    lastName: text(passenger.lastName || passenger.familyName || passenger.last_name || "PASSENGER"),
    firstName: text(passenger.firstName || passenger.givenName || passenger.first_name || ""),
    title: text(passenger.title || ""),
    sequenceNumber: text(passenger.sequenceNumber || passenger.sequence_number),
    cabinClass: text(passenger.cabinClass || "Y"),
    shortDate: dateDisplay(depDate),
    licensePlate: plate.licensePlate,
    licensePlateFormatted: plate.licensePlateFormatted,
    carrierTagNumber: plate.carrierTagNumber,
    airlineName: text(airlineName || booking.supplier || "SKANDI")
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
    const rawFlight = text(seg.marketingFlightNumber || seg.flightNumber || seg.flight_number, 20);
    const matchedCarrier = rawFlight.match(/^([A-Z0-9]{2})[A-Z]?\d+$/);
    const carrier = text(
      seg.marketingCarrier?.iataCode ||
      seg.carrier ||
      seg.supplier_code ||
      (matchedCarrier ? matchedCarrier[1] : ""),
      4
    );
    const flightNum =
      carrier && rawFlight.startsWith(carrier)
        ? rawFlight.slice(carrier.length).replace(/^\/+/, "")
        : rawFlight;

    values[`${segId}_destination`] = text(seg.destination?.iataCode || seg.destination);
    values[`${segId}_date`] = dateDisplay(seg.departingAt || seg.departureDate || seg.start_date);
    values[`${segId}_flightNum`] = flightNum;
    values[`${segId}_carrier`] = carrier;
    values[`${segId}_cityName`] = text(
      seg.destination?.cityName || seg.destination?.iataCode || seg.destination
    );
    values[`${segId}_label`] = index === 0 ? "TO" : "VIA";
  });

  if (iataOrderedFlights.length === 0 && booking.destination) {
    values.seg1_destination = text(booking.destination);
    values.seg1_date = dateDisplay(depDate);
    const fNum = text(booking.flightNumber || booking.flight_number, 20);
    const matched = fNum.match(/^([A-Z0-9]{2})[A-Z]?\d+$/);
    const carrier = matched ? matched[1] : fNum.replace(/[0-9]+$/, "");
    const numOnly = fNum.slice(carrier.length).replace(/^\/+/, "");
    values.seg1_carrier = carrier;
    values.seg1_flightNum = numOnly;
    values.seg1_cityName = text(booking.destination);
    values.seg1_label = "TO";
  }

  let zpl = TEMPLATE;
  for (const [key, val] of Object.entries(values)) {
    zpl = zpl.split(`{{${key}}}`).join(val);
  }
  return zpl;
}

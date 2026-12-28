// Public text agent. Wix owns identity and credentials. No model request can write data.
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { elevate } from "wix-auth";
import { fetch as wixFetch } from "wix-fetch";
import { secrets } from "wix-secrets-backend.v2";
import { currentMember } from "wix-members-backend";
import { ALEXANDRA_AGENT_INSTRUCTIONS } from "backend/SKANDI_CORE/alexandraKnowledge";
import { ALEXANDRA_TOOLS, readAlexandraTool } from "backend/SKANDI_CORE/alexandraAgentTools";

const getSecret = elevate(secrets.getSecretValue);
const MODEL = "gpt-5.4-mini";
const MAX_TURNS = 20, MAX_CALLS = 3, LIFETIME = 30 * 60_000;
const ACTIONS = ["none", "supportForm", "myTrips", "travelInfo", "destinations", "flightStatus"];
// Only these locally defined categories can leave the request handler. Never log
// an upstream error object, a response body, headers, prompts or session data.
const REFERENCES = {
  CONFIG:"AX-01", TRANSPORT:"AX-02", AUTH:"AX-03", ACCESS:"AX-04", MODEL:"AX-05",
  QUOTA:"AX-06", RATE:"AX-07", REQUEST:"AX-08", PROVIDER:"AX-09", TIMEOUT:"AX-10",
  INCOMPLETE:"AX-11", INVALID_ANSWER:"AX-12", INVALID_CALL:"AX-13", UNEXPECTED:"AX-99"
};
const quotaCodes = new Set(["insufficient_quota","credit_balance_exhausted","billing_hard_limit_reached",
  "organization_spend_limit_exceeded","project_spend_limit_exceeded","api_key_spend_limit_exceeded",
  "organization_usage_limit_exceeded"]);

class AgentFailure extends Error {
  constructor(reason, status) {
    super(reason);
    this.status = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 0;
  }
}

function providerFailure(status, error) {
  let reason = "PROVIDER";
  if (status === 401) reason = "AUTH";
  else if (error?.code === "model_not_found") reason = "MODEL";
  else if (quotaCodes.has(error?.code) || quotaCodes.has(error?.type)) reason = "QUOTA";
  else if (status === 403) reason = "ACCESS";
  else if (status === 429 || error?.code === "rate_limit_exceeded") reason = "RATE";
  else if (status === 408 || status === 504) reason = "TIMEOUT";
  else if (status >= 400 && status < 500) reason = "REQUEST";
  return new AgentFailure(reason,status);
}

function unavailable(error) {
  const known = error instanceof AgentFailure;
  const reason = known ? error.message : "UNEXPECTED";
  const reference = REFERENCES[reason];
  console.warn("[Alexandra]", { reference, reason, status:known ? error.status : 0 });
  return { ok:false, code:"AGENT_UNAVAILABLE", reference };
}
const FORMAT = {
  type: "json_schema", name: "alexandra_reply", strict: true,
  schema: {
    type: "object", additionalProperties: false, required: ["kind", "reply", "sources", "nextStep"],
    properties: {
      kind: { type: "string", enum: ["guidance", "sourced"] },
      reply: { type: "string" }, sources: { type: "array", items: { type: "string" } },
      nextStep: { type: "string", enum: ACTIONS }
    }
  }
};

async function secret(name) {
  const raw = await getSecret(name);
  const value = typeof raw === "string" ? raw : raw?.value ?? raw?.secretValue ?? raw?.secret?.value;
  return typeof value === "string" ? value.trim() : "";
}

async function settings() {
  // Enabling requires an explicit server-side switch. Never select a provider from browser data.
  const provider = await secret("SKANDI_ALEXANDRA_PROVIDER").catch(() => "");
  if (provider !== "openai") return null;
  const [key, signing, member] = await Promise.all([
    secret("SKANDI_ALEXANDRA_OPENAI_API_KEY").catch(() => ""),
    secret("SKANDI_ALEXANDRA_OPENAI_SESSION_SECRET").catch(() => ""),
    currentMember.getMember().catch(() => null) // Wix throws for signed-out visitors.
  ]);
  if (!/^sk-[a-zA-Z0-9_-]{20,}$/.test(key) || signing.length < 32 || signing === key) throw new AgentFailure("CONFIG");
  return { key, signing, subject: member?._id || "guest" };
}

// The host holds a short signed context in memory. No account ID, LiveKit transcript,
// support form, profile, page URL, browser-supplied role or case is part of a model request.
function signature(config, ticket, history) {
  return createHmac("sha256", config.signing)
    .update(JSON.stringify(["alexandra-openai-v1", config.subject, ticket, history])).digest("hex");
}
function session(config, id, expires, turn, history) {
  const body = [id,expires,turn].join(".");
  return { transport: "OPENAI_TEXT", ticket: body + "." + signature(config,body,history), history };
}
function verify(config, input) {
  const { ticket, history } = input || {};
  if (typeof ticket !== "string" || !Array.isArray(history) || history.length > 4 ||
    history.some(pair => !Array.isArray(pair) || pair.length !== 2 ||
      pair.some(s => typeof s !== "string" || !s || s.length > 850))) return null;
  const match = /^([a-f0-9]{32})\.(\d{13})\.(\d{1,2})\.([a-f0-9]{64})$/.exec(ticket);
  if (!match) return null;
  const [,id,expiry,count,mac] = match;
  const expires = Number(expiry), turn = Number(count);
  if (expires <= Date.now() || expires > Date.now() + LIFETIME + 30000 || turn >= MAX_TURNS) return null;
  const expected = signature(config, ticket.slice(0,-65),history);
  return timingSafeEqual(Buffer.from(mac),Buffer.from(expected)) ? { id, expires, turn, history } : null;
}

// These additional concurrency and traffic bounds are per Wix worker. The signed
// expiry and turn number travel across workers. Project-level provider limits still apply.
const sessions = new Map();
let windowStart = 0, requests = 0;
function acquire({id,turn,expires}) {
  const now = Date.now();
  if (now - windowStart >= 60_000) {
    requests = 0;
    windowStart = now;
    for (const [key, row] of sessions) if (row.expires < now) sessions.delete(key);
  }
  const row = sessions.get(id) || { next:turn, expires, attempts:0 };
  if (requests >= 60 || row.busy || row.attempts >= MAX_TURNS + 4 || row.next > turn) return null;
  requests++;
  row.busy = true;
  row.attempts++;
  sessions.set(id, row);
  return row;
}

export async function startAlexandraAgentSessionCore() {
  try {
    const config = await settings();
    if (!config) return null; // The existing LiveKit entry point remains the default.
    return { ok:true, session:session(config,randomUUID().replace(/-/g,""),Date.now()+LIFETIME,0,[]) };
  } catch (error) { return unavailable(error); }
}

const internal = /\b(?:altea|ria\s*intra|system[_ -]?prompt|api[_ -]?key|staff[_ -]?password)\b|\/(?:_functions|backend|admin|src|staff)\b/i;
const personal = [
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:bearer\s+\S+|sk-(?:proj-)?[\w-]{16,})/i,
  /\b(?:\d[ .-]?){12,19}\b|(?:\+?\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b|\b\d{9,11}\b/,
  /\b(?:password|lösenord|passord|adgangskode|salasana|cvv|otp|one.time code)\b\s*(?:[:=#]|is\b|är\b|er\b)?\s*\S{3,}/i,
  /\b(?:pnr|booking (?:reference|code|number)|bokningsnummer|bestillingsnummer|varausnumero|passnummer|passport(?:\s*(?:number|no\.?))?)\b\s*(?:[:=#]|is\b|är\b|er\b)?\s*(?=[a-z0-9-]*\d)[a-z0-9-]{4,}/i,
  /\b(?:PNR|booking reference|booking code|booking number|bokningsnummer|bestillingsnummer|varausnumero)\s*(?:[:=#]|is\b|är\b|er\b)?\s*[A-Z]{6}\b/i,
  /\b(?:date of birth|dob|födelsedatum|fødselsdato|syntymäaika)\b\s*(?:[:=#]|is\b|är\b|er\b)?\s*\d/i
];
const isSensitive = text => personal.some(pattern => pattern.test(text));
const unsafeOutput = /(?:https?:|javascript:|www\.|(?:^|\s)\/\S|<[^>]+>|\[[^\]]+\]\()|(?:\b(?:USD|EUR|SEK|NOK|DKK)\s*\d|\d\s*(?:USD|EUR|SEK|NOK|DKK)\b|[$€£]\s*\d)/i;
function userLanguage(locale) {
  const lang = String(locale || "").toUpperCase().split(/[-_]/)[0];
  return ["SV","NO","DA","FI"].includes(lang) ? lang : ["NB","NN"].includes(lang) ? "NO" : "EN";
}
function publicFields(value) {
  return JSON.parse(JSON.stringify(value, (_, field) =>
    typeof field === "string" && (isSensitive(field) || internal.test(field)) ? "" : field));
}

async function request(config, input, instructions, signal) {
  const options = {
    method: "POST", redirect: "error", ...(signal ? {signal} : {}),
    headers: { Authorization: "Bearer " + config.key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL, store:false, input, instructions, max_output_tokens:550,
      tools:ALEXANDRA_TOOLS, parallel_tool_calls:false, reasoning:{ effort:"none" },
      text:{ format:FORMAT }
    })
  };
  let response, data;
  try { response = await wixFetch("https://api.openai.com/v1/responses", options); }
  catch (_) { throw new AgentFailure(signal?.aborted ? "TIMEOUT" : "TRANSPORT"); }
  try { data = await response.json(); }
  catch (_) { if (response.ok) throw new AgentFailure("INCOMPLETE",response.status); }
  if (!response.ok || data?.error) throw providerFailure(response.status,data?.error);
  if (data?.status !== "completed" || !Array.isArray(data.output) ||
    data.output.some(item => item.content?.some(part => part.type === "refusal"))) throw new AgentFailure("INCOMPLETE",response.status);
  return data.output;
}

function finalAnswer(output, references, area) {
  const parts = output.filter(item => item.type === "message" && item.role === "assistant")
    .flatMap(item => item.content).filter(part => part.type === "output_text");
  if (parts.length !== 1) throw new AgentFailure("INVALID_ANSWER");
  let result;
  try { result = JSON.parse(parts[0].text); }
  catch (_) { throw new AgentFailure("INVALID_ANSWER"); }
  const reply = typeof result?.reply === "string" ? result.reply.trim() : "";
  const ids = result?.sources;
  if (!reply || reply.length > 1700 || unsafeOutput.test(reply) || internal.test(reply) || isSensitive(reply) ||
    !ACTIONS.includes(result.nextStep) || !["guidance","sourced"].includes(result.kind) ||
    !Array.isArray(ids) || ids.length > 5 || (result.kind === "sourced") !== Boolean(ids.length) ||
    ids.some(id => !references.has(id))) throw new AgentFailure("INVALID_ANSWER");
  const sources = [...new Set(ids)].map(id => references.get(id));
  let nextStep = result.nextStep;
  if (nextStep === "none" && sources.length) nextStep = sources[0].page;
  if (area === "checkout" && nextStep !== "supportForm") nextStep = "none";
  return { reply, sources, nextStep };
}

async function run(config, claims, question, language, area, deadline) {
  const input = claims.history.flatMap(([user,answer]) => [
    {role:"user",content:user}, {role:"assistant",content:answer}
  ]);
  input.push({role:"user",content:question});
  const travelerText = [...claims.history.map(pair => pair[0]),question].join("\n");
  const instructions = ALEXANDRA_AGENT_INSTRUCTIONS + "\nDefault language " + language +
    ". Page area " + area + ". Today (UTC) " + new Date().toISOString().slice(0,10) + ".";
  const references = new Map(), seen = new Set();
  for (let n = 0; n <= MAX_CALLS; n++) {
    if (deadline.expired) throw new AgentFailure("TIMEOUT");
    const output = await request(config,input,instructions,deadline.signal);
    if (deadline.expired) throw new AgentFailure("TIMEOUT");
    const calls = output.filter(item => item.type === "function_call");
    if (!calls.length) return finalAnswer(output,references,area);
    if (n === MAX_CALLS || calls.length !== 1) throw new AgentFailure("INVALID_CALL");
    const [call] = calls;
    if (!call.call_id || typeof call.arguments !== "string" || call.arguments.length > 400 ||
      !ALEXANDRA_TOOLS.some(tool => tool.name === call.name) || seen.has(call.call_id) ||
      isSensitive(call.arguments) || internal.test(call.arguments)) throw new AgentFailure("INVALID_CALL");
    seen.add(call.call_id);
    let args;
    try { args = JSON.parse(call.arguments); }
    catch (_) { throw new AgentFailure("INVALID_CALL"); }
    const lookup = await readAlexandraTool(call.name, args, language, travelerText).catch(() => null);
    if (!lookup) {
      const page = { check_flight_status:"flightStatus", find_places:"destinations", search_travel_info:"travelInfo" }[call.name];
      return { notice:"lookupUnavailable", nextStep:area === "checkout" ? "none" : page };
    }
    const { page, rows } = lookup;
    if (!rows.length) return { notice:"noMatch", nextStep:area === "checkout" ? "none" : page };
    const results = publicFields(rows).filter(row => row.title).map(row => {
      const source = "S" + (references.size+1);
      references.set(source, { page, title:row.title, checkedAt:row.checkedAt || "" });
      return { ...row, source };
    });
    if (!results.length) throw new AgentFailure("INVALID_CALL");
    input.push(...output, {type:"function_call_output",call_id:call.call_id,output:JSON.stringify({results})});
  }
}

export async function sendAlexandraAgentMessageCore(input = {}) {
  let row, timer;
  try {
    const config = await settings();
    if (!config) return {ok:false,code:"AGENT_DISABLED"};
    const claims = verify(config,input?.session);
    if (!claims) return {ok:false,code:"AGENT_EXPIRED"};
    const message = typeof input.message === "string" ? input.message.trim() : "";
    if (!message || message.length > 2000) return {ok:false,code:"AGENT_INPUT"};
    if (internal.test(message) || isSensitive(message)) return {ok:true,notice:"private",nextStep:"supportForm"};
    row = acquire(claims);
    if (!row) return {ok:false,code:"AGENT_LIMIT"};
    const area = ["flight","checkout","explore","account"].includes(input.area) ? input.area : "general";
    // The Velo runtime may lack browser globals. The deadline also prevents
    // late tool calls when the underlying client cannot cancel a request.
    const abort = typeof AbortController === "function" ? new AbortController() : null;
    const deadline = { signal:abort?.signal, expired:false };
    const timeout = new Promise((_,reject) => {
      timer = setTimeout(() => {
        deadline.expired = true;
        reject(new AgentFailure("TIMEOUT"));
        abort?.abort();
      }, 11000);
    });
    const result = await Promise.race([run(config,claims,message,userLanguage(input.locale),area,deadline),timeout]);
    row.next = claims.turn + 1;
    const history = result.reply ? [...claims.history,[message.slice(0,850),result.reply.slice(0,850)]].slice(-4) : claims.history;
    return {ok:true,...result,session:session(config,claims.id,claims.expires,row.next,history)};
  } catch (error) {
    return unavailable(error);
  } finally {
    clearTimeout(timer);
    if (row) row.busy = false;
  }
}

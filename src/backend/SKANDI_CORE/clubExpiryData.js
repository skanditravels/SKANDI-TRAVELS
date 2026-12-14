// Private CLUB expiry projection. Wix Loyalty remains the points authority.
// No webMethod, HTTP endpoint, mutation or client import.
import { accounts, programs, tiers, rewards } from "wix-loyalty.v2";
import { elevate } from "wix-auth";
import { members } from "@wix/members";
import { emailSubscriptions } from "@wix/email-subscriptions";
import { auth } from "@wix/essentials";
import { restRequest } from "backend/SKANDI_CORE/supabaseServer";
import { EMAIL_PLATFORM } from "backend/SKANDI_CORE/automationEmailConfig";
import { APP_ROUTES } from "public/siteMap";
import { getCustomerMemberFieldsCore } from "backend/SKANDI_CORE/customerSession";

const getAccount = elevate(accounts.getAccountBySecondaryId);
const getProgram = elevate(programs.getLoyaltyProgram);
const getTiers = elevate(tiers.getTiersProgram);
const listRewards = elevate(rewards.listRewards);
const getMember = auth.elevate(members.getMember);
const querySubscriptions = auth.elevate(emailSubscriptions.queryEmailSubscriptions);
const DAY = 86400000;
const HORIZON_DAYS = 30;
const fmt = new Intl.NumberFormat("en-US");
const dateTime = new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"long", year:"numeric", hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23", timeZone:"UTC" });
const month = new Intl.DateTimeFormat("en-US", { month:"long", year:"numeric", timeZone:"UTC" });
const id = v => typeof v === "string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
const safe = v => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= 160 && !/[<>{}\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(v);
const email = v => String(v || "").trim().toLowerCase();
const n = v => Number.isSafeInteger(v) && v >= 0;
const fail = () => { throw new Error("CLUB_EXPIRY_BINDING_UNVERIFIED"); };
const check = ok => { if (!ok) fail(); };

export function projectExpiry(account, now = Date.now()) {
  const balance = account?.points?.balance;
  const expiring = account?.pointsExpiration?.expiringPointsAmount;
  const raw = account?.pointsExpiration?.expirationDate;
  if (!Number.isFinite(now)) fail();
  if (expiring === 0) return null;
  check(n(balance) && n(expiring) && expiring > 0 && expiring <= balance);
  check(raw instanceof Date || (typeof raw === "string" && /T.*(?:Z|[+-]\d\d:\d\d)$/i.test(raw)));
  const end = new Date(raw).getTime();
  check(Number.isFinite(end));
  const difference = end - now;
  if (difference <= 0 || difference > HORIZON_DAYS * DAY) return null;
  const days = Math.floor(difference / DAY);
  return { expirationKey: new Date(end).toISOString(), balance, expiring,
    fields: { clubPoints:fmt.format(balance), expiring:fmt.format(expiring), remainingPoints:fmt.format(balance-expiring),
      ends:dateTime.format(end)+" UTC", statementDate:dateTime.format(now)+" UTC",
      daysUntilExpiry: days === 0 ? "Less than 24 hours remaining" : days+" full "+(days === 1 ? "day" : "days")+" remaining" } };
}

export function marketingAllowed(profile, subscription, loginEmail) {
  return profile?.marketing_consent === true && !!loginEmail &&
    email(subscription?.email) === email(loginEmail) && subscription?.subscriptionStatus === "SUBSCRIBED";
}
async function getMarketingPermission(profile, loginEmail) {
  if (profile.marketing_consent !== true || !loginEmail) return false;
  try {
    const result = await querySubscriptions({email:{$in:[loginEmail]}},{paging:{limit:2,offset:0}});
    const matches = result?.subscriptions?.filter(s=>email(s.email)===loginEmail);
    return Array.isArray(matches) && matches.length === 1 && marketingAllowed(profile,matches[0],loginEmail);
  } catch (_) { return false; }
}
async function promotionDetails(account, projection) {
  const tierProgram = await getTiers();
  const enabled = tierProgram?.programSettings?.status === "ENABLED";
  const tierId = account.tier?.id || "";
  const actualTier = enabled && tierId ? (tierProgram.tiers || []).find(t=>(t._id || t.id)===tierId) : null;
  const name = enabled && tierId ? actualTier?.tierDefinition?.name : tierProgram?.programSettings?.baseTierDefinition?.name;
  const createdRaw = account._createdDate || account.createdDate;
  const created = new Date(createdRaw).getTime();
  if (!safe(name) || !Number.isFinite(created) || created > Date.now()) return null;
  let rewardSuggestion = "Sign in to review the reward options available for your membership.";
  try {
    const response = await listRewards({cursorPaging:{limit:100}});
    const eligible = [];
    for (const reward of Array.isArray(response?.rewards) ? response.rewards : []) {
      if (reward?.active !== true || !safe(reward.name)) continue;
      const configs = Object.values(reward.couponReward || {}).flatMap(x=>Array.isArray(x?.configsByTier)?x.configsByTier:[]);
      const match = configs.filter(x=>(x.tierId || "")===tierId);
      if (match.length !== 1) continue;
      const cost = match[0]?.costInPoints;
      if (!n(cost) || cost <= 0 || cost > projection.balance) continue;
      eligible.push({name:reward.name,cost});
    }
    eligible.sort((a,b)=>a.cost-b.cost || a.name.localeCompare(b.name));
    if (eligible.length) {
      const candidate = "Listed reward: "+eligible[0].name+" — "+fmt.format(eligible[0].cost)+" points. Check eligibility in My SKANDI.";
      if (safe(candidate)) rewardSuggestion = candidate;
    }
  } catch (_) { /* Optional recommendation unavailable. Use neutral account guidance. */ }
  return {membershipTier:name,memberSince:month.format(created),rewardSuggestion};
}

export async function readClubExpiry(contactId, { includeMarketing = true } = {}) {
  check(id(contactId));
  const result = await getAccount({contactId});
  const account = result?.account || result;
  const accountId = account?._id || account?.id;
  const memberId = account?.memberId;
  check(id(accountId) && id(memberId) && account.contactId === contactId);
  const projection = projectExpiry(account);
  if (!projection) return null;
  const [programResult,memberResult,profiles] = await Promise.all([
    getProgram(),getMember(memberId,{fieldsets:["FULL"]}),
    restRequest({table:"customer_profiles",method:"GET",prefer:"",query:{wix_member_id:"eq."+memberId,select:"wix_member_id,is_loyalty_member,marketing_consent",limit:2}})
  ]);
  const program = programResult?.loyaltyProgram;
  const member = memberResult?.member || memberResult;
  check(program?.status === "ACTIVE" && (member?._id || member?.id) === memberId && member.status === "APPROVED" && member.contactId === contactId);
  check(Array.isArray(profiles) && profiles.length === 1 && profiles[0].wix_member_id === memberId && profiles[0].is_loyalty_member === true);
  const profile=profiles[0];
  const fields = getCustomerMemberFieldsCore(member);
  const name = fields.firstName;
  const greeting = safe(name) ? "Dear "+name+"," : "Dear Club member,";
  const actionUrl = new URL(APP_ROUTES.myProfile + "?section=club&view=activity",EMAIL_PLATFORM.siteUrl).href;
  let promo = null;
  if (includeMarketing && await getMarketingPermission(profile,email(member.loginEmail))) {
    try { promo=await promotionDetails(account,projection); } catch (_) { /* Service fallback. */ }
  }
  return {accountId,memberId,contactId,expirationKey:projection.expirationKey,
    fields:{...projection.fields,greeting,actionUrl},promo};
}

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {createHash} from "node:crypto";
import * as validation from "../src/backend/SKANDI_CORE/platformValidation.js";
import {buildFinanceEnterprise} from "../src/backend/SKANDI_CORE/financeEnterprise.js";

const actor="10000000-1111-4000-8000-123456789012", other="20000000-1111-4000-8000-123456789012";
const id="30000000-1111-4000-8000-123456789012", run="40000000-1111-4000-8000-123456789012";
const at="2026-12-01T12:00:00Z", email="member@example.test";
const plain=s=>s.replace(/^import\b[\s\S]*?;/gm,"").replace(/^export /gm,"");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
function fixture(module,tables,permissions=[]){
  const session={authorized:true,loggedIn:true,permissionKeys:permissions,profile:{id:actor,agentUserId:actor,skId:"AB1234"}};
  const calls=[],rendered=[];
  const context=vm.createContext({...validation,createHash,members:{},auth:{elevate:f=>f},memberAuthentication:{},secrets:{},
    SkandiError:class extends Error{constructor(code,message){super(code);this.code=code;}},
    requireStaffPortalSessionCore:async()=>session,getStaffPortalSessionCore:async()=>session,
    authorizeReservations:module==="reservations"
      ? vm.runInNewContext(plain(read("src/backend/SKANDI_CORE/reservationAccess.js"))+"\nrequireReservationsAccessCore",{getStaffPortalSessionCore:async()=>session})
      : undefined,
    hasUniformControlAccessCore:()=>session.isSystemAdmin,
    renderDocumentPdf:async input=>{rendered.push(input);return {base64:"JVBERi0=",fileName:"sample.pdf"};},
    restRequest:async x=>{
      calls.push(x);
      const rows=tables[x.table]??=[];
      if (x.method==="POST") {
        const row={id:"saved",created_at:at,...x.body};rows.push(row);return [row];
      }
      const matching=rows.filter(r=>Object.entries(x.query||{}).every(([k,v])=>{
        if(typeof v!=="string" || k.includes("->"))return true;
        if(v.startsWith("eq."))return String(r[k])===v.slice(3);
        if(v.startsWith("in.("))return v.slice(4,-1).split(",").includes(String(r[k]));
        return true;
      }));
      if (x.method==="PATCH") for (const r of matching) Object.assign(r,x.body);
      return structuredClone(matching);
    }});
  vm.runInContext(plain(read("src/backend/SKANDI_CORE/"+module+".js")),context);
  return {api:context,session,calls,rendered};
}
test("Payroll publishes only the session employee's finalized calculations and rechecks each PDF",async()=>{
  const row={id,agent_user_id:actor,payroll_run_id:run,status:"calculated",earnings:110,deductions:10,net_pay:100,
    currency:"USD",hours:5,updated_at:at,display_name:"Test",sk_id:"AB1234",hourly_rate:22,payload:{private:"hidden"}};
  const period={id:run,status:"draft",currency:"USD",run_code:"RUN-01",period_code:"2026-11",finalized_at:at};
  const {api,session,rendered}=fixture("payroll",{staff_payroll_run_lines:[row,{...row,id:other,agent_user_id:other}],staff_payroll_runs:[period]});
  const get=(extra={})=>api.downloadMyPayrollStatementCore({lineId:id,updatedAt:at,finalizedAt:at,...extra});
  assert.equal((await api.getPayrollWorkspaceCore()).self.payslips.length,0);
  await assert.rejects(get(),/UNAVAILABLE/);
  period.status="finalized";
  const slips=(await api.getPayrollWorkspaceCore()).self.payslips;
  assert.equal(slips.length,1);assert.equal(slips[0].period,"2026-11");
  assert.doesNotMatch(JSON.stringify(slips),/hourlyRate|hidden/);
  assert.equal((await get()).lineId,id);
  assert.match(JSON.stringify(rendered),/USD 100.00/);
  session.isSystemAdmin=true;
  await assert.rejects(get({lineId:other,agentUserId:other}),/UNAVAILABLE/);
  await assert.rejects(get({updatedAt:"old"}),/UNAVAILABLE/);
  row.status="pending_amounts";await assert.rejects(get(),/UNAVAILABLE/);
  assert.equal(rendered.length,1);
});

test("Finance distinguishes current, unlinked, mismatched and unavailable sign-off evidence",()=>{
  const doc={id,contract_id:"SUP",document_code:"CONTRACT",version:4,live_signed:"old",live_approved:"a",status:"DRAFT",requires_signature:true,requires_approval:true};
  const rows={documentInstances:[doc],documentSignatures:[{id:"old",document_id:id,signed_at:at}],
    documentApprovals:[{id:"a",document_id:id,decision:"APPROVED",decided_at:at}]};
  const status={documentSignatures:{ok:true},documentApprovals:{ok:true}};
  const view=()=>buildFinanceEnterprise(rows,status).agreements[0];
  assert.equal(view().signatureEvidence,"Pending");assert.equal(view().approvalEvidence,"Pending");
  Object.assign(doc,{status:"ISSUED",requires_signature:false,requires_approval:false,issued_at:at});
  assert.equal(view().signatureEvidence,"No current link");
  Object.assign(doc,{issued_signed:"old",issued_approved:"a"});
  assert.equal(view().signatureEvidence,"Recorded");assert.equal(view().approvalEvidence,"Recorded");
  rows.documentSignatures[0].document_id=other;rows.documentApprovals[0].decision="REJECTED";
  assert.equal(view().signatureEvidence,"Check link");assert.equal(view().approvalEvidence,"Check link");
  status.documentApprovals.truncated=true;assert.equal(view().approvalEvidence,"Unknown");
  assert.doesNotMatch(JSON.stringify(view()),/issued_signed|live_signed|issued_approved|live_approved/);
});

test("Uniform acknowledgements are bound to the active text, staff identity and displayed update time",async()=>{
  const policy={id,policy_key:"REG",policy_version:"v2",title:"Uniform",body:"Current rules",active:true,updated_at:at};
  const receipts=[];
  const {api,session,rendered}=fixture("uniform",{uniform_policies:[policy],uniform_policy_acknowledgements:receipts});
  const input={policyId:id,policyVersion:"v2",updatedAt:at,confirmed:true,agentUserId:other};
  const sign=(changes={})=>api.acknowledgeUniformPolicyCore({...input,...changes});
  await assert.rejects(sign({confirmed:false}),/CONFIRM_REQUIRED/);
  await assert.rejects(sign({policyId:other}),/POLICY_CHANGED/);
  await assert.rejects(sign({policyVersion:"v1"}),/POLICY_CHANGED/);
  await assert.rejects(sign({updatedAt:"old"}),/POLICY_CHANGED/);
  assert.equal(receipts.length,0);
  await api.getUniformPolicyPdfCore(input);assert.equal(rendered[0].sections[0].text,policy.body);
  assert.equal((await sign()).acknowledged,true);await sign();
  assert.equal(receipts.length,1);assert.equal(receipts[0].agent_user_id,actor);
  const latest=await api.latestPolicy();
  assert.ok(await api.policyReceipt(latest,actor));assert.equal(await api.policyReceipt(latest,other),null);
  assert.equal(await api.policyReceipt({...latest,body:"Different"},actor),null);
  session.isSystemAdmin=true;
  await assert.rejects(api.saveUniformPolicyCore({policy:{policyKey:"REG",policyVersion:"v2",expectedUpdatedAt:at,body:"Changed"}}),/NEW_VERSION/);
  policy.active=false;await assert.rejects(sign(),/POLICY_CHANGED/);
  await assert.rejects(api.getUniformPolicyPdfCore(input),/POLICY_CHANGED/);
});

test("ALTEA records an issued booking document request without claiming email delivery",async()=>{
  const doc={id,booking_id:run,document_type:"booking_confirmation",status:"issued",issued_at:at,updated_at:at,
    payload:{provider:"SKANDI",renderVariant:"BOOKING_CONFIRMATION",assetId:"asset",assetStatus:"STORED"}};
  const link={provider_document_id:id,provider:"SKANDI",status:"ACTIVE",booking_id:run,payload:{assetId:"asset"}};
  const events=[];
  const {api,session}=fixture("reservations",{altea_documents:[doc],altea_bookings:[{id:run,customer_email:email}],
    altea_booking_documents:[link],altea_pnr_history:events,altea_booking_components:[{id:other,booking_id:run}]},["altea"]);
  const request=(extra={})=>api.requestAlteaDocumentDeliveryCore({bookingId:run,documentId:id,updatedAt:at,recipient:email,...extra});
  session.permissionPreset="read-only";await assert.rejects(request(),/DENIED/);session.permissionPreset="sales";
  for (const changes of [{documentId:other},{recipient:"other@example.test"},{updatedAt:"old"},{componentId:other},{bookingId:other}])
    await assert.rejects(request(changes));
  doc.status="reissued";await assert.rejects(request());doc.status="issued";
  link.payload.assetId="wrong";await assert.rejects(request());link.payload.assetId="asset";
  assert.equal(events.length,0);
  const result=await request();
  assert.equal(result.status,"REQUEST_RECORDED");assert.equal(result.request.payload.documentId,id);
  assert.equal(doc.status,"issued");assert.equal(events[0].event_type,"DOCUMENT_DELIVERY_REQUESTED");
  doc.document_type="voucher";Object.assign(doc.payload,{componentId:other,renderVariant:"TOUR_TICKET"});
  await assert.rejects(request());await request({componentId:other});assert.equal(events.length,2);
});

test("SuccessFactors reviews only assigned candidate evidence and keeps completed packets closed",async()=>{
  const applicant={id:actor,applicant_id:"APP-01",email};
  const packet={id,packet_id:"PKT-A",candidate_id:actor,email,status:"COMPLETED",updated_at:at,
    access_token:"private-token",payload:{packetType:"EMPLOYMENT_OFFER",documentIds:["DOC-1","DOC-2"]}};
  const doc={id:run,document_id:"DOC-1",candidate_id:actor,title:"Offer",verification_status:"VERIFIED",document_type:"EMPLOYMENT_OFFER",
    file_url:"private-file",payload:{applicantVisible:true}};
  const ack={entity_id:"DOC-1",status:"ACKNOWLEDGED",member_id:email,active:true,file_url:"private-signature",payload:{
    packetId:"PKT-A",candidateId:actor,electronicConsent:true,domain:"CAREERS",executedAt:at}};
  const {api,session}=fixture("orgStructure",{career_applicant_accounts:[applicant,{id:other,email}],
    career_document_packets:[packet],career_documents:[doc,{...doc,id:other,candidate_id:other,document_id:"DOC-2"}],
    document_acknowledgements:[ack]},["recruiting.read","recruiting.manage"]);
  const input={packetId:id,candidateId:actor,updatedAt:at};
  await assert.rejects(api.getRecruitingPacketReviewCore(input),/NOT_FOUND/);
  session.isHr=true;
  await assert.rejects(api.getRecruitingPacketReviewCore({...input,candidateId:other}),/NOT_FOUND/);
  await assert.rejects(api.getRecruitingPacketReviewCore({...input,updatedAt:"old"}),/CHANGED/);
  const review=await api.getRecruitingPacketReviewCore(input);
  assert.equal(review.items.length,1);assert.ok(review.incomplete);
  assert.equal(review.items[0].decision,"ACKNOWLEDGED");
  assert.doesNotMatch(JSON.stringify(review),/private|email|access_token|file_url/);
  ack.payload.packetId="PKT-B";assert.equal((await api.getRecruitingPacketReviewCore(input)).items[0].decision,"");
  await assert.rejects(api.resendRecruitingDocumentPacketCore(input),/PACKET_CLOSED/);
  packet.status="CREATED";const result=await api.resendRecruitingDocumentPacketCore(input);
  assert.equal(result.packet.status,"PENDING_SEND");assert.doesNotMatch(JSON.stringify(result),/private-token/);
  await assert.rejects(api.resendRecruitingDocumentPacketCore(input),/CHANGED/);
});

test("Uniform Center distribution follows the current controlled hash and never records an acknowledgement",async()=>{
  const source={policy_id:"p",document_id:"UNI",version:"1.0",title:"Uniform",active:true,scope:"internal",
    status:"Published",content_hash:"abc",sections:[{title:"Care",bodyHtml:"Instructions"}]};
  const uniform={id,document_id:"UNI",policy_version:"1.0",title:"Uniform",body:"Current",active:true,updated_at:at,payload:{}};
  const {api,calls}=fixture("uniform",{uniform_policies:[uniform],legal_policies:[source]});
  api.policyEdition=row=>row;
  api.policyBlocks=()=>[{label:"Care",text:"Instructions"}];
  assert.equal(await api.uniformPolicyLinkedCore("UNI","1.0"),false);
  uniform.payload.controlledHash=(await api.uniformSource("UNI","1.0")).fingerprint;
  assert.equal(await api.uniformPolicyLinkedCore("UNI","1.0"),true);
  assert.equal(await api.uniformPolicyLinkedCore("UNI","1.1"),false);
  source.sections[0].bodyHtml="Revised";
  await assert.rejects(api.uniformPolicyLinkedCore("UNI","1.0"),/UNIFORM_POLICY_CHANGED/);
  assert.ok(calls.every(c=>!c.method||c.method==="GET"));
});

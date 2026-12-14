import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,timingSafeEqual} from "node:crypto";
import {Buffer} from "node:buffer";

async function exerciseRecruiting(source, crypto, assert) {
  const future=new Date(Date.now()+3600000).toISOString();
  const expired=new Date(Date.now()-1000).toISOString();
  const token="verified-session";
  const hash=value=>crypto.createHash("sha256").update(value,"utf8").digest("hex");
  const id="11111111-1111-4111-8111-111111111111", other="22222222-2222-4222-8222-222222222222";
  const email="candidate@example.invalid", otherEmail="other@example.invalid";
  const data={
    career_candidate_profiles:[{id:"profile-a",email,email_verified_at:future}],
    career_applicant_sessions:[{id:"session-a",entity_id:hash(token),active:true,status:"ACTIVE",member_id:email,payload:{expiresAt:future,candidateProfileId:"profile-a"}},{id:"legacy",entity_id:hash("legacy"),active:true,status:"ACTIVE",member_id:email,payload:{expiresAt:future}}],
    career_applicant_accounts:[{id,applicant_id:"CAND-A",email,candidate_profile_id:"profile-a"},{id:other,applicant_id:"CAND-B",email:otherEmail,candidate_profile_id:"profile-b"}],
    career_document_packets:[
      {id:"one",packet_id:"PACK-A",candidate_id:id,email,access_token:"packet-secret",payload:{accessTokenExpiresAt:future,documentIds:["DOC-A"]}},
      {id:"two",packet_id:"PACK-LEGACY",candidate_id:"CAND-A",email,access_token:"old",payload:{}},
      {id:"three",packet_id:"PACK-B",candidate_id:other,email:otherEmail,payload:{}},
      {id:"four",packet_id:"PACK-EXPIRED",candidate_id:id,email,access_token:"expired",payload:{accessTokenExpiresAt:expired}}
    ],
    career_documents:[
      {id:"d1",document_id:"DOC-A",candidate_id:id,payload:{applicantVisible:true}},
      {id:"d2",document_id:"DOC-HR",candidate_id:id,payload:{}},
      {id:"d3",document_id:"DOC-B",candidate_id:other,payload:{applicantVisible:true}}
    ]
  };
  const restRequest=async({table,method,query})=>{
    if(method!=="GET")throw Error("Unexpected mutation in ownership test");
    return (data[table]||[]).filter(row=>Object.entries(query||{}).every(([key,value])=>{
      if(typeof value!=="string")return true;
      if(value.startsWith("eq."))return String(row[key])===value.slice(3);
      if(value.startsWith("in.("))return value.slice(4,-1).split(",").includes(String(row[key]));
      return true;
    }));
  };
  const code=source.replace(/^import\s+[\s\S]*?;\s*$/gm,"").replace(/^export\s+(?=(async\s+)?function|const|let|class)/gm,"");
  const api=new Function("restRequest","createHash","timingSafeEqual","Buffer",code+"\nreturn {candidateReferences,packetAuthorization,documentsForPacket,requireCandidateProfile,prepareCareerApplicationUploadsCore};")(restRequest,crypto.createHash,crypto.timingSafeEqual,crypto.Buffer);
  const cases=[
    ["UUID and business reference",async()=>assert.deepEqual([...api.candidateReferences(data.career_applicant_accounts.slice(0,1))],[id,"CAND-A"])],
    ["verified session owns UUID packet",async()=>assert.equal((await api.packetAuthorization({sessionToken:token,packetId:"PACK-A"})).candidate.id,id)],
    ["verified session owns legacy reference",async()=>assert.equal((await api.packetAuthorization({sessionToken:token,packetId:"PACK-LEGACY"})).candidate.id,id)],
    ["other applicant denied",async()=>assert.rejects(()=>api.packetAuthorization({sessionToken:token,packetId:"PACK-B"}),{code:"CAREERS_DOCUMENT_ACCESS_DENIED"})],
    ["incorrect direct token denied",async()=>assert.rejects(()=>api.packetAuthorization({email,token:"wrong",packetId:"PACK-A"}),{code:"CAREERS_DOCUMENT_ACCESS_DENIED"})],
    ["correct direct token accepted",async()=>assert.equal((await api.packetAuthorization({email,token:"packet-secret",packetId:"PACK-A"})).candidate.id,id)],
    ["undated legacy link denied",async()=>assert.rejects(()=>api.packetAuthorization({email,token:"old",packetId:"PACK-LEGACY"}),{code:"CAREERS_DOCUMENT_ACCESS_DENIED"})],
    ["expired link denied",async()=>assert.rejects(()=>api.packetAuthorization({email,token:"expired",packetId:"PACK-EXPIRED"}),{code:"CAREERS_DOCUMENT_ACCESS_DENIED"})],
    ["old session must reverify",async()=>assert.rejects(()=>api.requireCandidateProfile({sessionToken:"legacy"}),{code:"CAREERS_SESSION_REQUIRED"})],
    ["anonymous upload blocked",async()=>assert.rejects(()=>api.prepareCareerApplicationUploadsCore({email}),{code:"CAREERS_SESSION_REQUIRED"})],
    ["different upload email blocked",async()=>assert.rejects(()=>api.prepareCareerApplicationUploadsCore({sessionToken:token,email:otherEmail}),{code:"CAREERS_EMAIL_MISMATCH"})],
    ["scoped document list excludes HR-only and other applicants",async()=>assert.deepEqual((await api.documentsForPacket(await api.packetAuthorization({sessionToken:token,packetId:"PACK-A"}))).map(x=>x.documentId),["DOC-A"])],
    ["legacy packet excludes unmarked HR documents",async()=>assert.deepEqual((await api.documentsForPacket(await api.packetAuthorization({sessionToken:token,packetId:"PACK-LEGACY"}))).map(x=>x.documentId),["DOC-A"])]
  ];
  for(const [name,run] of cases){try{await run();}catch(error){throw Error(name+": "+error.message,{cause:error});}}
  return cases.map(([name])=>name);
}

test("Careers verified identity and packet ownership regression",async()=>{
  const source=readFileSync(new URL("../src/backend/SKANDI_CORE/careers.js",import.meta.url),"utf8");
  await exerciseRecruiting(source,{createHash,timingSafeEqual,Buffer},assert);
});

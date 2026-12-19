import { strict as assert } from "node:assert";
import { test } from "node:test";
import { agentIds, supportAnswer, supportRequest, supportRoles, canUseSupportAgent } from "../server/support";

test("registers four support agents and a veterinary research specialist", () => {
  assert.deepEqual(agentIds, ["appointments", "onboarding", "billing", "technical", "research"]);
  assert.equal(Object.keys(supportRoles).length, 5);
  for (const id of agentIds) {
    assert.ok(supportRoles[id].title.length > 0);
    assert.ok(supportRoles[id].instructions.length > 0);
  }
});

test("validates the support request agent and message", () => {
  const parsed = supportRequest.parse({ agent: "billing", message: "¿Cómo funciona la suscripción?" });
  assert.equal(parsed.agent, "billing");
  assert.deepEqual(parsed.history, []);
  assert.throws(() => supportRequest.parse({ agent: "medical", message: "hola" }));
});

test("does not pretend to answer when the AI provider is not configured", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    await assert.rejects(
      supportAnswer({ agent: "technical", message: "No puedo iniciar sesión", history: [] }),
      /SUPPORT_PROVIDER_NOT_CONFIGURED/,
    );
  } finally {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test("research mode is permitted only for veterinarians; existing support is unaffected", () => {
  assert.equal(supportRequest.parse({ agent: "research", message: "Cómo evaluar un estudio" }).agent, "research");
  assert.equal(canUseSupportAgent("research", "VETERINARIAN"), true);
  for (const role of ["PET_OWNER", "RECEPTIONIST", "TECHNICIAN", "CLINIC_ADMIN", "SUPER_ADMIN", "unknown"]) {
    assert.equal(canUseSupportAgent("research", role), false);
    assert.equal(canUseSupportAgent("appointments", role), true);
  }
});

test("research instructions set evidence, privacy and clinical boundaries", () => {
  const instructions = supportRoles.research.instructions;
  assert.match(instructions, /no live literature retrieval/i);
  assert.match(instructions, /do not invent references/i);
  assert.match(instructions, /do not recommend medications, doses, treatment/i);
  assert.match(instructions, /patient-identifying information/i);
  assert.match(instructions, /emergency veterinary service immediately/i);
  assert.match(instructions, /PubMed/);
  assert.match(instructions, /WSAVA/);
});

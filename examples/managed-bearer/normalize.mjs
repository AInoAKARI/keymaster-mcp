// Integration reference ONLY. This is not an authenticator, a Keymaster tool,
// or Frantic production code. Use in a trusted request handler, never in model output.
export function normalizeAgentToken(authorization, body) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return {ok:false,code:"invalid_request"};
  const present = Object.prototype.hasOwnProperty.call(body, "agent_token");
  const bodyToken = present ? body.agent_token : undefined;
  const valid = v => typeof v === "string" && /^[A-Za-z0-9\-._~+/]+=*$/.test(v);
  if (present && !valid(bodyToken))
    return {ok:false,code:"invalid_agent_credential"};
  let headerToken;
  if (authorization !== undefined) {
    if (typeof authorization !== "string")
      return {ok:false,code:"invalid_authorization"};
    const m = /^Bearer +([A-Za-z0-9\-._~+/]+=*)$/i.exec(authorization);
    if (!m || m[0] !== authorization)
      return {ok:false,code:"invalid_authorization"};
    headerToken = m[1];
  }
  if (present && headerToken && bodyToken !== headerToken)
    return {ok:false,code:"conflicting_agent_credentials"};
  const token = headerToken ?? bodyToken;
  return token ? {ok:true,token} : {ok:false,code:"missing_agent_credential"};
}

# Controlematrix OWASP ASVS 5.0

Stand: 22 december 2026, branch `security/hardening`. Bron: de officiële lijst van versie 5.0.0 (345 eisen, waarvan 253 op niveau 1 en 2).

**Dit is geen verklaring dat Mafix aan ASVS voldoet.** VERIFIED betekent getest of gemeten. IMPLEMENTED — NOT YET VERIFIED betekent: de code is nagelezen, maar er is geen aparte test. De volledige tekst van elke eis staat in de [officiële norm](https://github.com/OWASP/ASVS/tree/v5.0.0).

| Status | Niveau 1 | Niveau 2 | Totaal |
|---|---|---|---|
| VERIFIED | 25 | 30 | 55 |
| IMPLEMENTED — NOT YET VERIFIED | 25 | 48 | 73 |
| PARTIALLY IMPLEMENTED | 7 | 30 | 37 |
| PENDING | 0 | 7 | 7 |
| BLOCKED | 5 | 21 | 26 |
| NOT APPLICABLE WITH JUSTIFICATION | 8 | 47 | 55 |
| Totaal | 70 | 183 | 253 |

## Gekozen eisen van niveau 3

| Eis | Status | Uitvoering |
|---|---|---|
| Recente login voor beheeracties (7.5) | VERIFIED | tests/auth-security |
| Sterkere inlog voor beheer (6.3) | PARTIALLY IMPLEMENTED | Code uit een app; geen beveiligingssleutel (passkey) |
| Bescherming tegen gelijktijdig gebruik (15.4) | VERIFIED | AI-budget en video: tests/openai, media-studio |
| CSP-meldingen verzamelen (3.4) | VERIFIED | tests/security-hardening |

## V1 Encoding and Sanitization

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V1.1.1 | 2 | Encoding and Sanitization Architecture | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.1.2 | 2 | Encoding and Sanitization Architecture | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.2.1 | 1 | Injection Prevention | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.2.2 | 1 | Injection Prevention | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.2.3 | 1 | Injection Prevention | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.2.4 | 1 | Injection Prevention | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.2.5 | 1 | Injection Prevention | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.2.6 | 2 | Injection Prevention | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.2.7 | 2 | Injection Prevention | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.2.8 | 2 | Injection Prevention | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.2.9 | 2 | Injection Prevention | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.3.1 | 1 | Sanitization | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.3.2 | 1 | Sanitization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.3.3 | 2 | Sanitization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.3.4 | 2 | Sanitization | VERIFIED | SVG-controle: tests/security-hardening |
| V1.3.5 | 2 | Sanitization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.3.6 | 2 | Sanitization | VERIFIED | safe-fetch: tests/security-boundaries, seo |
| V1.3.7 | 2 | Sanitization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.3.8 | 2 | Sanitization | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.3.9 | 2 | Sanitization | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.3.10 | 2 | Sanitization | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.3.11 | 2 | Sanitization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.4.1 | 2 | Memory, String, and Unmanaged Code | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.4.2 | 2 | Memory, String, and Unmanaged Code | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.4.3 | 2 | Memory, String, and Unmanaged Code | NOT APPLICABLE WITH JUSTIFICATION | Geen LDAP, XPath, LaTeX, HTML-editor, JNDI, memcache of handmatig geheugenbeheer |
| V1.5.1 | 1 | Safe Deserialization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |
| V1.5.2 | 2 | Safe Deserialization | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: React en de Supabase-client coderen zelf; geen `eval`, geen HTML van gebruikers, vaste argumenten voor ffmpeg |

## V2 Validation and Business Logic

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V2.1.1 | 1 | Validation and Business Logic Documentation | PARTIALLY IMPLEMENTED | Regels staan als schema in de code, niet als apart document |
| V2.1.2 | 2 | Validation and Business Logic Documentation | PARTIALLY IMPLEMENTED | Regels staan als schema in de code, niet als apart document |
| V2.1.3 | 2 | Validation and Business Logic Documentation | IMPLEMENTED — NOT YET VERIFIED | Limieten in SECURITY_ARCHITECTURE; zod op de server |
| V2.2.1 | 1 | Input Validation | IMPLEMENTED — NOT YET VERIFIED | Limieten in SECURITY_ARCHITECTURE; zod op de server |
| V2.2.2 | 1 | Input Validation | IMPLEMENTED — NOT YET VERIFIED | Limieten in SECURITY_ARCHITECTURE; zod op de server |
| V2.2.3 | 2 | Input Validation | PARTIALLY IMPLEMENTED | Regels staan als schema in de code, niet als apart document |
| V2.3.1 | 1 | Business Logic Security | VERIFIED | Claims, budgetreservering en limieten: tests/publishing, openai, media-studio, auth-security |
| V2.3.2 | 2 | Business Logic Security | VERIFIED | Claims, budgetreservering en limieten: tests/publishing, openai, media-studio, auth-security |
| V2.3.3 | 2 | Business Logic Security | PARTIALLY IMPLEMENTED | Belangrijke stappen via databasefuncties; niet elke reeks is één transactie |
| V2.3.4 | 2 | Business Logic Security | VERIFIED | Claims, budgetreservering en limieten: tests/publishing, openai, media-studio, auth-security |
| V2.4.1 | 2 | Anti-automation | VERIFIED | Claims, budgetreservering en limieten: tests/publishing, openai, media-studio, auth-security |

## V3 Web Frontend Security

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V3.2.1 | 1 | Unintended Content Interpretation | VERIFIED | Bijlagen als download met sandbox: tests/security-hardening |
| V3.2.2 | 1 | Unintended Content Interpretation | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: tekst via React; cookies HttpOnly en SameSite=Lax |
| V3.3.1 | 1 | Cookie Setup | PARTIALLY IMPLEMENTED | Secure staat aan; naam heeft geen `__Host-` of `__Secure-` |
| V3.3.2 | 2 | Cookie Setup | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: tekst via React; cookies HttpOnly en SameSite=Lax |
| V3.3.3 | 2 | Cookie Setup | PENDING | Naam wijzigen logt iedereen uit; apart plannen |
| V3.3.4 | 2 | Cookie Setup | IMPLEMENTED — NOT YET VERIFIED | Nagelezen: tekst via React; cookies HttpOnly en SameSite=Lax |
| V3.4.1 | 1 | Browser Security Mechanism Headers | VERIFIED | Headers gemeten op productie en in de productiebuild |
| V3.4.2 | 1 | Browser Security Mechanism Headers | IMPLEMENTED — NOT YET VERIFIED | CORS alleen op nieuwsbrief en contactformulier, zonder cookies |
| V3.4.3 | 2 | Browser Security Mechanism Headers | PARTIALLY IMPLEMENTED | Basisregels afgedwongen, strikte regels melden alleen (PA-11) |
| V3.4.4 | 2 | Browser Security Mechanism Headers | VERIFIED | Headers gemeten op productie en in de productiebuild |
| V3.4.5 | 2 | Browser Security Mechanism Headers | VERIFIED | Headers gemeten op productie en in de productiebuild |
| V3.4.6 | 2 | Browser Security Mechanism Headers | VERIFIED | Headers gemeten op productie en in de productiebuild |
| V3.5.1 | 1 | Browser Origin Separation | VERIFIED | tests/same-origin |
| V3.5.2 | 1 | Browser Origin Separation | NOT APPLICABLE WITH JUSTIFICATION | Geen vertrouwen op CORS-preflight; geen postMessage |
| V3.5.3 | 1 | Browser Origin Separation | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |
| V3.5.4 | 2 | Browser Origin Separation | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |
| V3.5.5 | 2 | Browser Origin Separation | NOT APPLICABLE WITH JUSTIFICATION | Geen vertrouwen op CORS-preflight; geen postMessage |
| V3.7.1 | 2 | Other Browser Security Considerations | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |
| V3.7.2 | 2 | Other Browser Security Considerations | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |

## V4 API and Web Service

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V4.1.1 | 1 | Generic Web Service Security | IMPLEMENTED — NOT YET VERIFIED | Next.js zet het type |
| V4.1.2 | 2 | Generic Web Service Security | PARTIALLY IMPLEMENTED | Hostinger stuurt ook API-verkeer van HTTP door |
| V4.1.3 | 2 | Generic Web Service Security | BLOCKED | Afhankelijk van de proxy van Hostinger (PA-10) |
| V4.2.1 | 2 | HTTP Message Structure Validation | BLOCKED | Serverinstelling van Hostinger |
| V4.3.1 | 2 | GraphQL | NOT APPLICABLE WITH JUSTIFICATION | Geen GraphQL |
| V4.3.2 | 2 | GraphQL | NOT APPLICABLE WITH JUSTIFICATION | Geen GraphQL |
| V4.4.1 | 1 | WebSocket | NOT APPLICABLE WITH JUSTIFICATION | Geen WebSockets in Mafix |
| V4.4.2 | 2 | WebSocket | NOT APPLICABLE WITH JUSTIFICATION | Geen WebSockets in Mafix |
| V4.4.3 | 2 | WebSocket | NOT APPLICABLE WITH JUSTIFICATION | Geen WebSockets in Mafix |
| V4.4.4 | 2 | WebSocket | NOT APPLICABLE WITH JUSTIFICATION | Geen WebSockets in Mafix |

## V5 File Handling

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V5.1.1 | 2 | File Handling Documentation | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE en file-check.ts |
| V5.2.1 | 1 | File Upload and Content | VERIFIED | tests/security-hardening; privébucket gelezen in productie |
| V5.2.2 | 1 | File Upload and Content | VERIFIED | tests/security-hardening; privébucket gelezen in productie |
| V5.2.3 | 2 | File Upload and Content | VERIFIED | tests/security-hardening; privébucket gelezen in productie |
| V5.3.1 | 1 | File Storage | VERIFIED | tests/security-hardening; privébucket gelezen in productie |
| V5.3.2 | 1 | File Storage | VERIFIED | tests/security-hardening; privébucket gelezen in productie |
| V5.4.1 | 2 | File Download | VERIFIED | Bestandsnaam wordt opgeschoond: tests/security-hardening |
| V5.4.2 | 2 | File Download | VERIFIED | Bestandsnaam wordt opgeschoond: tests/security-hardening |
| V5.4.3 | 2 | File Download | PENDING | Geen virusscanner (D-12) |

## V6 Authentication

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V6.1.1 | 1 | Authentication Documentation | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.1.2 | 2 | Authentication Documentation | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.1.3 | 2 | Authentication Documentation | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.2.1 | 1 | Password Security | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.2.2 | 1 | Password Security | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.2.3 | 1 | Password Security | PARTIALLY IMPLEMENTED | Recente login in plaats van het oude wachtwoord (D-03) |
| V6.2.4 | 1 | Password Security | PARTIALLY IMPLEMENTED | Voorspelbare woorden, geen lijst van 3000 |
| V6.2.5 | 1 | Password Security | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.2.6 | 1 | Password Security | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.2.7 | 1 | Password Security | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.2.8 | 1 | Password Security | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.2.9 | 2 | Password Security | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.2.10 | 2 | Password Security | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.2.11 | 2 | Password Security | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.2.12 | 2 | Password Security | PENDING | PA-08 |
| V6.3.1 | 1 | General Authentication Security | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.3.2 | 1 | General Authentication Security | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.3.3 | 2 | General Authentication Security | PARTIALLY IMPLEMENTED | Verplicht voor Mafix-beheer, vrij voor klanten (D-02) |
| V6.3.4 | 2 | General Authentication Security | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.4.1 | 1 | Authentication Factor Lifecycle and Recovery | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.4.2 | 1 | Authentication Factor Lifecycle and Recovery | IMPLEMENTED — NOT YET VERIFIED | Beschreven in SECURITY_ARCHITECTURE of nagelezen |
| V6.4.3 | 2 | Authentication Factor Lifecycle and Recovery | VERIFIED | tests/auth-security; uitnodigingen ook in databasetest |
| V6.4.4 | 2 | Authentication Factor Lifecycle and Recovery | PARTIALLY IMPLEMENTED | Herstel is handwerk door Mafix; identiteitscontrole niet vastgelegd |
| V6.5.1 | 2 | General Multi-factor authentication requirements | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.5.2 | 2 | General Multi-factor authentication requirements | NOT APPLICABLE WITH JUSTIFICATION | Geen herstelcodes, sms, SAML of eis aan de sterkte bij Google |
| V6.5.3 | 2 | General Multi-factor authentication requirements | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.5.4 | 2 | General Multi-factor authentication requirements | NOT APPLICABLE WITH JUSTIFICATION | Geen herstelcodes, sms, SAML of eis aan de sterkte bij Google |
| V6.5.5 | 2 | General Multi-factor authentication requirements | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.6.1 | 2 | Out-of-Band authentication mechanisms | NOT APPLICABLE WITH JUSTIFICATION | Geen herstelcodes, sms, SAML of eis aan de sterkte bij Google |
| V6.6.2 | 2 | Out-of-Band authentication mechanisms | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.6.3 | 2 | Out-of-Band authentication mechanisms | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.8.1 | 2 | Authentication with an Identity Provider | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.8.2 | 2 | Authentication with an Identity Provider | BLOCKED | Uitgevoerd door Supabase Auth; niet zelf te meten |
| V6.8.3 | 2 | Authentication with an Identity Provider | NOT APPLICABLE WITH JUSTIFICATION | Geen herstelcodes, sms, SAML of eis aan de sterkte bij Google |
| V6.8.4 | 2 | Authentication with an Identity Provider | NOT APPLICABLE WITH JUSTIFICATION | Geen herstelcodes, sms, SAML of eis aan de sterkte bij Google |

## V7 Session Management

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V7.1.1 | 2 | Session Management Documentation | PARTIALLY IMPLEMENTED | Beschreven; er is geen maximum aan sessies of duur |
| V7.1.2 | 2 | Session Management Documentation | PARTIALLY IMPLEMENTED | Beschreven; er is geen maximum aan sessies of duur |
| V7.1.3 | 2 | Session Management Documentation | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |
| V7.2.1 | 1 | Fundamental Session Management Security | VERIFIED | Elke route controleert bij Supabase: tests/security-boundaries |
| V7.2.2 | 1 | Fundamental Session Management Security | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |
| V7.2.3 | 1 | Fundamental Session Management Security | BLOCKED | Uitgevoerd door Supabase Auth |
| V7.2.4 | 1 | Fundamental Session Management Security | BLOCKED | Uitgevoerd door Supabase Auth |
| V7.3.1 | 2 | Session Timeout | PENDING | Vereist betaald Supabase-plan |
| V7.3.2 | 2 | Session Timeout | PENDING | Vereist betaald Supabase-plan |
| V7.4.1 | 1 | Session Termination | PARTIALLY IMPLEMENTED | Mafix weigert direct; een toegangstoken blijft bij de database-API geldig tot het verloopt |
| V7.4.2 | 1 | Session Termination | VERIFIED | tests/auth-security |
| V7.4.3 | 2 | Session Termination | VERIFIED | tests/auth-security |
| V7.4.4 | 2 | Session Termination | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |
| V7.4.5 | 2 | Session Termination | PARTIALLY IMPLEMENTED | Per gebruiker via Supabase; klant kan alleen alles tegelijk uitloggen |
| V7.5.1 | 2 | Defenses Against Session Abuse | VERIFIED | tests/auth-security |
| V7.5.2 | 2 | Defenses Against Session Abuse | PARTIALLY IMPLEMENTED | Per gebruiker via Supabase; klant kan alleen alles tegelijk uitloggen |
| V7.6.1 | 2 | Federated Re-authentication | PARTIALLY IMPLEMENTED | Beschreven; er is geen maximum aan sessies of duur |
| V7.6.2 | 2 | Federated Re-authentication | IMPLEMENTED — NOT YET VERIFIED | Nagelezen |

## V8 Authorization

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V8.1.1 | 1 | Authorization Documentation | IMPLEMENTED — NOT YET VERIFIED | Rollenmatrix |
| V8.1.2 | 2 | Authorization Documentation | PARTIALLY IMPLEMENTED | Alleen de belangrijkste velden beschreven |
| V8.2.1 | 1 | General Authorization Design | VERIFIED | Matrix met 8 soorten bezoekers: tests/security-hardening; databasetest |
| V8.2.2 | 1 | General Authorization Design | VERIFIED | Matrix met 8 soorten bezoekers: tests/security-hardening; databasetest |
| V8.2.3 | 2 | General Authorization Design | PARTIALLY IMPLEMENTED | Getest; in productie pas na PA-01 |
| V8.3.1 | 1 | Operation Level Authorization | VERIFIED | Matrix met 8 soorten bezoekers: tests/security-hardening; databasetest |
| V8.4.1 | 2 | Other Authorization Considerations | VERIFIED | Matrix met 8 soorten bezoekers: tests/security-hardening; databasetest |

## V9 Self-contained Tokens

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V9.1.1 | 1 | Token source and integrity | IMPLEMENTED — NOT YET VERIFIED | Mafix vraagt Supabase om elk token te controleren |
| V9.1.2 | 1 | Token source and integrity | BLOCKED | Tokens worden door Supabase gemaakt en gecontroleerd |
| V9.1.3 | 1 | Token source and integrity | BLOCKED | Tokens worden door Supabase gemaakt en gecontroleerd |
| V9.2.1 | 1 | Token content | BLOCKED | Tokens worden door Supabase gemaakt en gecontroleerd |
| V9.2.2 | 2 | Token content | BLOCKED | Tokens worden door Supabase gemaakt en gecontroleerd |
| V9.2.3 | 2 | Token content | BLOCKED | Tokens worden door Supabase gemaakt en gecontroleerd |
| V9.2.4 | 2 | Token content | BLOCKED | Tokens worden door Supabase gemaakt en gecontroleerd |

## V10 OAuth and OIDC

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V10.1.1 | 2 | Generic OAuth and OIDC Security | IMPLEMENTED — NOT YET VERIFIED | Tokens blijven op de server; vaste adressen per leverancier |
| V10.1.2 | 2 | Generic OAuth and OIDC Security | VERIFIED | State, PKCE en cookie: tests/google-business, gmail-backend, security-boundaries |
| V10.2.1 | 2 | OAuth Client | VERIFIED | State, PKCE en cookie: tests/google-business, gmail-backend, security-boundaries |
| V10.2.2 | 2 | OAuth Client | IMPLEMENTED — NOT YET VERIFIED | Tokens blijven op de server; vaste adressen per leverancier |
| V10.3.1 | 2 | OAuth Resource Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.3.2 | 2 | OAuth Resource Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.3.3 | 2 | OAuth Resource Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.3.4 | 2 | OAuth Resource Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.4.1 | 1 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.2 | 1 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.3 | 1 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.4 | 1 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.5 | 1 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.6 | 2 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.7 | 2 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.8 | 2 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.9 | 2 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.10 | 2 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.4.11 | 2 | OAuth Authorization Server | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server |
| V10.5.1 | 2 | OIDC Client | BLOCKED | Inloggen met Google loopt via Supabase Auth |
| V10.5.2 | 2 | OIDC Client | BLOCKED | Inloggen met Google loopt via Supabase Auth |
| V10.5.3 | 2 | OIDC Client | BLOCKED | Inloggen met Google loopt via Supabase Auth |
| V10.5.4 | 2 | OIDC Client | BLOCKED | Inloggen met Google loopt via Supabase Auth |
| V10.5.5 | 2 | OIDC Client | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.6.1 | 2 | OpenID Provider | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OpenID-provider |
| V10.6.2 | 2 | OpenID Provider | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OpenID-provider |
| V10.7.1 | 2 | Consent Management | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.7.2 | 2 | Consent Management | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |
| V10.7.3 | 2 | Consent Management | NOT APPLICABLE WITH JUSTIFICATION | Mafix is geen OAuth-server of API voor derden |

## V11 Cryptography

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V11.1.1 | 2 | Cryptographic Inventory and Documentation | PARTIALLY IMPLEMENTED | Sleutelwissel werkt; algoritme wisselen vraagt een codewijziging |
| V11.1.2 | 2 | Cryptographic Inventory and Documentation | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.2.1 | 2 | Secure Cryptography Implementation | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.2.2 | 2 | Secure Cryptography Implementation | PARTIALLY IMPLEMENTED | Sleutelwissel werkt; algoritme wisselen vraagt een codewijziging |
| V11.2.3 | 2 | Secure Cryptography Implementation | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.3.1 | 1 | Encryption Algorithms | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.3.2 | 1 | Encryption Algorithms | VERIFIED | AES-256-GCM: tests/security-hardening |
| V11.3.3 | 2 | Encryption Algorithms | VERIFIED | AES-256-GCM: tests/security-hardening |
| V11.4.1 | 1 | Hashing and Hash-based Functions | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.4.2 | 2 | Hashing and Hash-based Functions | BLOCKED | Supabase Auth bewaart wachtwoorden |
| V11.4.3 | 2 | Hashing and Hash-based Functions | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.4.4 | 2 | Hashing and Hash-based Functions | NOT APPLICABLE WITH JUSTIFICATION | Geen sleutels uit wachtwoorden, geen eigen handtekeningen |
| V11.5.1 | 2 | Random Values | IMPLEMENTED — NOT YET VERIFIED | Overzicht in SECURITY_ARCHITECTURE; Node-crypto |
| V11.6.1 | 2 | Public Key Cryptography | NOT APPLICABLE WITH JUSTIFICATION | Geen sleutels uit wachtwoorden, geen eigen handtekeningen |

## V12 Secure Communication

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V12.1.1 | 1 | General TLS Security Guidance | VERIFIED | Gemeten op mafix.nl |
| V12.1.2 | 2 | General TLS Security Guidance | BLOCKED | Instelling van Hostinger |
| V12.1.3 | 2 | General TLS Security Guidance | NOT APPLICABLE WITH JUSTIFICATION | Geen clientcertificaten of interne diensten |
| V12.2.1 | 1 | HTTPS Communication with External Facing Services | VERIFIED | Gemeten op mafix.nl |
| V12.2.2 | 1 | HTTPS Communication with External Facing Services | VERIFIED | Gemeten op mafix.nl |
| V12.3.1 | 2 | General Service to Service Communication Security | IMPLEMENTED — NOT YET VERIFIED | Alle leveranciers via HTTPS met normale certificaatcontrole |
| V12.3.2 | 2 | General Service to Service Communication Security | IMPLEMENTED — NOT YET VERIFIED | Alle leveranciers via HTTPS met normale certificaatcontrole |
| V12.3.3 | 2 | General Service to Service Communication Security | NOT APPLICABLE WITH JUSTIFICATION | Geen clientcertificaten of interne diensten |
| V12.3.4 | 2 | General Service to Service Communication Security | NOT APPLICABLE WITH JUSTIFICATION | Geen clientcertificaten of interne diensten |

## V13 Configuration

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V13.1.1 | 2 | Configuration Documentation | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V13.2.1 | 2 | Backend Communication Configuration | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V13.2.2 | 2 | Backend Communication Configuration | PARTIALLY IMPLEMENTED | De serversleutel mag alles; geheimen staan in hPanel, niet in een kluis |
| V13.2.3 | 2 | Backend Communication Configuration | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V13.2.4 | 2 | Backend Communication Configuration | PARTIALLY IMPLEMENTED | Interne adressen geblokkeerd; websites van klanten zijn vrij |
| V13.2.5 | 2 | Backend Communication Configuration | PENDING | Niet mogelijk op dit hostingplan |
| V13.3.1 | 2 | Secret Management | PARTIALLY IMPLEMENTED | De serversleutel mag alles; geheimen staan in hPanel, niet in een kluis |
| V13.3.2 | 2 | Secret Management | PARTIALLY IMPLEMENTED | De serversleutel mag alles; geheimen staan in hPanel, niet in een kluis |
| V13.4.1 | 1 | Unintended Information Leakage | VERIFIED | Productie: 403 en 405 |
| V13.4.2 | 2 | Unintended Information Leakage | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V13.4.3 | 2 | Unintended Information Leakage | BLOCKED | Serverinstelling van Hostinger |
| V13.4.4 | 2 | Unintended Information Leakage | VERIFIED | Productie: 403 en 405 |
| V13.4.5 | 2 | Unintended Information Leakage | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |

## V14 Data Protection

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V14.1.1 | 2 | Data Protection Documentation | PARTIALLY IMPLEMENTED | PRIVACY.md; bewaartermijnen ontbreken |
| V14.1.2 | 2 | Data Protection Documentation | PARTIALLY IMPLEMENTED | PRIVACY.md; bewaartermijnen ontbreken |
| V14.2.1 | 1 | General Data Protection | PARTIALLY IMPLEMENTED | Alleen het eenmalige uitnodigingstoken staat in een link |
| V14.2.2 | 2 | General Data Protection | VERIFIED | `no-store` gemeten; browserkopie: tests/security-hardening |
| V14.2.3 | 2 | General Data Protection | IMPLEMENTED — NOT YET VERIFIED | Geen trackers; `no-store` op klantroutes |
| V14.2.4 | 2 | General Data Protection | PARTIALLY IMPLEMENTED | PRIVACY.md; bewaartermijnen ontbreken |
| V14.3.1 | 1 | Client-side Data Protection | VERIFIED | `no-store` gemeten; browserkopie: tests/security-hardening |
| V14.3.2 | 2 | Client-side Data Protection | IMPLEMENTED — NOT YET VERIFIED | Geen trackers; `no-store` op klantroutes |
| V14.3.3 | 2 | Client-side Data Protection | PARTIALLY IMPLEMENTED | Reviews staan tijdelijk in het tabblad, tot uitloggen |

## V15 Secure Coding and Architecture

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V15.1.1 | 1 | Secure Coding and Architecture Documentation | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V15.1.2 | 2 | Secure Coding and Architecture Documentation | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V15.1.3 | 2 | Secure Coding and Architecture Documentation | PARTIALLY IMPLEMENTED | Zware functies begrensd, niet alle beschreven |
| V15.2.1 | 1 | Security Architecture and Dependencies | VERIFIED | `npm audit`: 0 |
| V15.2.2 | 2 | Security Architecture and Dependencies | VERIFIED | Harde stop en limieten: tests/security-hardening |
| V15.2.3 | 2 | Security Architecture and Dependencies | PARTIALLY IMPLEMENTED | De demo staat bewust in productie, zonder klantgegevens |
| V15.3.1 | 1 | Defensive Coding | PARTIALLY IMPLEMENTED | Zware functies begrensd, niet alle beschreven |
| V15.3.2 | 2 | Defensive Coding | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V15.3.3 | 2 | Defensive Coding | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V15.3.4 | 2 | Defensive Coding | BLOCKED | Afhankelijk van de proxy van Hostinger (PA-10) |
| V15.3.5 | 2 | Defensive Coding | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |
| V15.3.6 | 2 | Defensive Coding | PARTIALLY IMPLEMENTED | Zware functies begrensd, niet alle beschreven |
| V15.3.7 | 2 | Defensive Coding | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE; nagelezen |

## V16 Security Logging and Error Handling

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V16.1.1 | 2 | Security Logging Documentation | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE |
| V16.2.1 | 2 | General Logging | PARTIALLY IMPLEMENTED | Beveiligingslog compleet; gewone fouten hebben alleen een code |
| V16.2.2 | 2 | General Logging | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE |
| V16.2.3 | 2 | General Logging | IMPLEMENTED — NOT YET VERIFIED | SECURITY_ARCHITECTURE |
| V16.2.4 | 2 | General Logging | VERIFIED | tests/auth-security |
| V16.2.5 | 2 | General Logging | VERIFIED | tests/auth-security |
| V16.3.1 | 2 | Security Events | VERIFIED | tests/auth-security |
| V16.3.2 | 2 | Security Events | VERIFIED | tests/auth-security |
| V16.3.3 | 2 | Security Events | PARTIALLY IMPLEMENTED | Beveiligingslog compleet; gewone fouten hebben alleen een code |
| V16.3.4 | 2 | Security Events | PARTIALLY IMPLEMENTED | Beveiligingslog compleet; gewone fouten hebben alleen een code |
| V16.4.1 | 2 | Log Protection | VERIFIED | tests/auth-security |
| V16.4.2 | 2 | Log Protection | BLOCKED | Toegang en bewaren bij Hostinger |
| V16.4.3 | 2 | Log Protection | PENDING | Geen apart logsysteem |
| V16.5.1 | 2 | Error Handling | VERIFIED | tests/security-hardening, auth-security |
| V16.5.2 | 2 | Error Handling | IMPLEMENTED — NOT YET VERIFIED | Time-outs en noodschakelaars |
| V16.5.3 | 2 | Error Handling | VERIFIED | tests/security-hardening, auth-security |

## V17 WebRTC

| Eis | Niveau | Onderdeel | Status | Uitvoering en bewijs |
|---|---|---|---|---|
| V17.1.1 | 2 | TURN Server | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |
| V17.2.1 | 2 | Media | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |
| V17.2.2 | 2 | Media | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |
| V17.2.3 | 2 | Media | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |
| V17.2.4 | 2 | Media | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |
| V17.3.1 | 2 | Signaling | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |
| V17.3.2 | 2 | Signaling | NOT APPLICABLE WITH JUSTIFICATION | Geen WebRTC |

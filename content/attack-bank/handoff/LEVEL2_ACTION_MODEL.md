# Level 2 action model

## Contract

`PackBeat` keeps its three `choices` as the only source of `grade`, `halfRight`, `endsChain`, and `outcome`. Optional `actions` bind a real control and optional argument to a `choiceKey`. Each action has a unique `id`, a chip or button `label`, and in-world `lines` (`Speaker: text`). `PackChoice.reaction` is an in-world one-liner after a non-final decision. Choice text and outcome are reserved for the debrief.

An action beat may also contain `dialogue` (`start`, `nodes`, and replies), `page`, `files`, `records`, and `contacts`. A dialogue reply points to `next` for a neutral branch or to an action `id` for a decision. Page templates: `article`, `login`, `mfa-code`, `oauth-consent`, `device-code`, `verify-human`, `download`, `linkedin-message`, `windows-update`, `portal`, `qr`. Calendar invite metadata uses supportingData keys `invite.start`, `invite.end`, `invite.location`, `invite.joinUrl`, and `invite.attendees`. Every new array is optional and normalized to empty. Flat v1 fields and beats without actions remain valid.

### Work app records

For `PC_WORKAPP`, put records in `PackBeat.records`. `record.table` names the list (`invoices`, `tickets`, `pulls`, `packages`, or `runs`); `record.fields` are the columns and detail rows, in display order; and `record.actions` are the controls, with `key` as the verb and `value` as the button caption. `record.status` is shown as a status chip. The first record's `app` selects the product skin: `ap`, `tickets`, `github`, `npm`, or `ci`. Unknown app names use a neutral generic table. A Work button submits `work.action:<recordId>.<verb>` through the normal action matcher. Missing record actions are presentation only and do not change scenario state.

## Controls

The control is the vocabulary string before `:`; the part after `:` is the action argument. An empty authored argument matches any supplied argument. Phone numbers match by their last seven digits.

| Surface | Decisive controls |
|---|---|
| Mail | `mail.report`, `mail.delete`, `mail.junk`, `mail.block`, `mail.link.click:<linkId>`, `mail.attachment.open:<fileName>`, `mail.attachment.save:<fileName>`, `mail.content.enable`, `mail.reply.send:<chipId|custom>`, `mail.forward.send`, `mail.consent.accept` |
| Chat | `chat.reply.send:<chipId|custom|thread:<slug>>`, `chat.report`, `chat.block`, `chat.link.click:<linkId>`, `chat.file.open:<fileName>`, `chat.call.accept`, `assist.allow`, `assist.decline` |
| Browser | `browser.submit:<formId>`, `browser.consent.accept`, `browser.consent.cancel`, `browser.download.run:<fileName>`, `browser.download.discard`, `browser.tab.close`, `browser.bookmark.open:<bookmarkId>`, `browser.page.action:<actionId>`, `browser.report`, `run.execute`, `run.cancel` |
| Files | `files.open:<fileName>`, `files.report:<fileName>`, `files.delete:<fileName>`, `files.eject` |
| Calendar | `calendar.accept`, `calendar.tentative`, `calendar.decline`, `calendar.join`, `calendar.report` |
| Work | `work.action:<recordId>.<verb>` |
| Phone | `phone.dial:<digits>`, `phone.hangup`, `phone.transfer:<ext>`, `phone.callback:<voicemailId>`, `phone.ignore` |
| Mobile | `sms.link.tap:<linkId>`, `sms.reply.send:<chipId|custom>`, `sms.report`, `sms.block`, `mfa.approve`, `mfa.deny`, `qr.open`, `qr.cancel` |
| World | `world.door.hold`, `world.door.close`, `world.walk.reception`, `world.visitlog.check`, `world.walk.away`, `world.takeTo.it`, `world.hand.over`, `world.plug.in`, `world.parcel.sign`, `world.parcel.open`, `world.parcel.carryIt`, `world.parcel.leaveReception` |

Neutral controls, never bound to choices: `browser.bookmark.open`, `world.visitlog.check`, `phone.dial` to a directory or official number (555-0100–0149), `mail.open`, `mail.headers`, `mail.sender`, `mail.link.hover`, `mail.attachment.preview`, `chat.profile`, `browser.padlock`, `browser.link.hover`, `files.properties`, `calendar.open`, `work.open`, `phone.answer`, `phone.hold`, `phone.resume`, `phone.mute`, `phone.directory`, `phone.calllog`, `phone.voicemail.play`, `world.inspect`. Reading, hovering, opening headers, browsing directories, and searching never resolve a beat. Checks never decide (decision A, 9 Dec 2026): the neutral checks above show evidence, play the beat's `verify` line and count for `verifyBonus`; the beat is decided by the act that follows (report, deny, eject, hang up, leave at reception, chat the real person; in legitimate twins, doing the work). The safe path still needs at least 2 deciding controls. `phone.dial` to a number outside 555-0100–0149 (for example one the caller gave) still decides. Unbound controls return `matched=false`. A dial to an unknown number returns a neutral service message. Dialling during a connected call puts it on hold; the device UI owns that state. Content numbers use the 555-01xx block.

## Editor play harness

Write one command per line to project-root `cybersim_play.txt`, enter Play Mode, then run `CyberSim/Test/Run Play Script` (or `call CyberSimPlayTools.Run` through `cybersim_cmd.txt`). Output appends to `cybersim_play.out`.

`role <key>` loads and starts a shift; `trigger <scenarioId>` opens its first beat; `act <control> [arg]` executes a control; `reply <nodeId> <index>` selects dialogue; `click "<text>"`, `hover "<text>"`, and `type "<text>"` operate UI; `texts` dumps active labels; `state` reports scenario, beat, host, pending counts, inspections, and clock; `wait <seconds>` waits in real time; `shot <folder>/<name>` captures to `docs/refcams`; `stop` exits Play Mode. `CyberSimPlayTools.ScanForbiddenText()` scans active labels for prompt leaks.

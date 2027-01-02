// Guide content: en. Translated from guideContent.zh.ts (authoritative mirror: 使用说明.md).
//
// Structure mirrors guideContent.zh.ts exactly: 46 sections, stable ids,
// identical block-type sequences. Inline markup supports **bold** and `code`.
import type { GuideContent } from './guideTypes';

export const guideContent: GuideContent = {
  metaTitle: "Nianyu User Guide",
  searchPlaceholder: "Search the guide…",
  closeLabel: "Close",
  sections: [
    {
      id: 'guide-start',
      title: 'Quick start',
      kw: ['start', 'launch', 'install', 'splash', 'single instance', 'first time', 'setup', 'wizard', 'begin', 'quick start', 'getting started'],
      body: [
        { type: 'p', text: "Nianyu is a local AI virtual-companion chat client; all data stays on your machine." },
        {
          type: 'ul',
          items: [
            "The first launch plays a splash animation (first launch only; it never repeats). The app runs as a single instance by default — clicking the icon again just focuses the existing window.",
            "First-time users get a setup wizard: add at least one model and you can start chatting. **At least one usable model is required to close the wizard (v3.0.65)**: with no model configured, clicking × or pressing ESC will not close it; a bottom notice asks you to add a model configuration and retracts linearly after 3 seconds. With a usable model, the wizard closes normally.",
            "After initial setup finishes, if **you do not have a single character card yet**, an **interactive tutorial you can skip** appears next (see “Tutorial (skippable)” below). Existing users who already have cards will not see it after upgrading.",
            "The left side of the main window holds the navigation and chat list; the right side is the chat area.",
          ],
        },
      ],
    },
    {
      id: 'guide-tutorial',
      title: 'Tutorial (skippable)',
      kw: ['tutorial', 'onboarding', 'guide', 'walkthrough', 'skip', 're-run', 'spotlight', 'first card', 'first chat', 'highlight'],
      body: [
        { type: 'p', text: "After initial setup finishes, if **you do not have a single character card yet**, Nianyu additionally pops up an **interactive tutorial** that uses a spotlight mask to walk you through the two most important steps on the real UI." },
        {
          type: 'ul',
          items: [
            "**Step 1 · Add your first character card**: click the highlighted “＋” to create a card (fill in the persona yourself, or import an existing PNG character card). The next step unlocks **only after the card is really created**.",
            "**Step 2 · Start your first chat**: click the “Chat” button on the character card to open the conversation and send your first message. The tutorial ends automatically **after your first message is really sent**.",
            "**Progress follows real completion**: it does not advance just because you clicked “Next” — each step advances only after the corresponding action is truly done. If you jump to another page midway, the mask retracts automatically and resumes when you come back. “Back / Next” at the bottom lets you flip manually at any time.",
            "**Skippable at any time**: “Skip tutorial” and “Close tutorial” in the top-right both record it as “seen”, and it will not reappear for the rest of this session.",
            "**Mutually exclusive with the initial setup wizard**: it only appears when “initial setup is done **and** the setup wizard is not currently shown **and** there is no character card yet” — all three at once — so **upgrading users with existing cards are never disturbed** (having any card prevents the trigger).",
            "**Re-run**: Settings → “About” section → click “Re-run tutorial”. This button only clears the “seen” flag and **jumps straight into the chat with the built-in tutor “Nian”** (the core of the tutorial is teaching users to interact with Nian; silently skipped if the Nian card does not exist). If you still have no character card, the tutorial will appear again on next launch.",
          ],
        },
        { type: 'p', text: "Difference from the “Re-run initial setup wizard” button: the latter walks you through the whole three-step model / character / theme wizard again, while the former only affects these two lightweight tutorial steps." },
      ],
    },
    {
      id: 'guide-model',
      title: 'Model management (second-level page)',
      kw: ['model', 'api', 'baseurl', 'key', 'config', 'management', 'default model', 'global parameters', 'temperature', 'topp', 'topk', 'probe', 'detect', 'capability', 'follow global', 'search', 'rate limit', 'qps', 'chat model switch', 'vision model'],
      body: [
        { type: 'p', text: "“Settings → Model management” is an independent second-level page that centralizes all model configuration:" },
        {
          type: 'ul',
          items: [
            "Add/edit models: Base URL, API Key, model name, context length, group tags, QPS rate limit, etc. **Neither the model name nor the Base URL is prefilled**; gray helper text below the input explains the format (e.g. enter the Base URL up to the version number and the app appends the API path automatically; the model name can be typed manually or picked via “Refresh model list”).",
            "Providers: OpenAI / DeepSeek / Anthropic / **Anthropic-compatible** / **Gemini (native API)** / Local models / OpenAI-compatible. Anthropic-compatible accepts a third-party gateway address (speaks /v1/messages); Gemini uses the native generateContent API (streaming is a native implementation). The former “Custom” provider has been removed; old configs migrate automatically to “OpenAI-compatible”.",
            "Global model parameters (defaults): streaming output, temperature (1.00), Top-P (0.95), Top-K (50). The model editor can override them individually; the “Follow global settings” checkbox is checked by default and unchecks automatically when you tweak values.",
            "Capability detection: real probe tests cover vision / tools / JSON / NSFW / streaming support and the context window, with results shown as badges. **Test scope** (below the detect button) decides which items are actually probed and is independent of the “capability tags” above; the scope freezes while detection is running.",
            "The QPS rate limit applies to “Detect capabilities / Test connection / Detect all”: it uses the QPS currently entered in the UI, and **unsaved drafts take effect immediately** (waits over 1 second are noted in the results).",
            "The model search box fuzzy-matches by **API config name or model name** (multi-word, case-insensitive); clicking a result scrolls to that model card and highlights it with a flash.",
            "**Vision model**: choose one from your added models in “Model management” (fuzzy search supported, list scrollable). Once set, every image sent in chat is interpreted and answered by that model (subject to the same QPS rate limit; replies go through the normal message pipeline); when unset, images are handled by each character's own model according to its “supports image input” capability. A card set as the vision model gets a “Vision” badge.",
            "“↺ Restore to global settings” clears a model's independent parameters in one click. Supported for all six provider types: DeepSeek / OpenAI / Anthropic / Local / Custom / OpenAI-compatible.",
          ],
        },
      ],
    },
    {
      id: 'guide-model-presets',
      title: 'Model parameter presets (one-click apply)',
      kw: ['preset', 'parameter preset', 'model preset', 'one-click', 'temperature', 'topp', 'topk', 'temperature', 'preset', 'immersive', 'gentle', 'creative', 'precise'],
      body: [
        { type: 'p', text: "In each model's “**Edit**” dialog, just above the “**▸ Advanced settings**” collapsible, there is a row of **parameter preset** buttons that apply a tuned combination of temperature / Top-P / Top-K in one click:" },
        {
          type: 'ul',
          items: [
            "**Immersive**: temperature 0.90 / Top-P 0.95 / Top-K 50 (immersive roleplay)",
            "**Gentle**: temperature 0.75 / Top-P 0.90 / Top-K 40 (warm companionship)",
            "**Creative**: temperature 1.00 / Top-P 0.95 / Top-K 60 (divergent creative writing, brainstorming)",
            "**Precise**: temperature 0.50 / Top-P 0.85 / Top-K 30 (technical Q&A, factual replies)",
          ],
        },
        {
          type: 'ul',
          items: [
            "**Custom rule**: clicking a preset applies it (the three values are written as this model's own values and “Follow global settings” is unchecked automatically); afterwards, any **manual change** to temperature / Top-P / Top-K (including the sliders in advanced settings, “None” to clear, “Restore to global settings” and “Restore defaults”) drops the preset state back to “**Custom**” and shows a summary of the current parameters.",
            "**Switch back**: in the custom state the preset buttons stay clickable — click any preset to switch back in one click.",
            "**Search shortcut**: typing “preset / parameter preset” in the settings search box locates the preset entry description on the model management page.",
            "Presets only affect the three values “temperature / Top-P / Top-K”; streaming, frequency penalty, presence penalty and custom requests are untouched.",
          ],
        },
      ],
    },
    {
      id: 'guide-error-diagnosis',
      title: 'Error diagnosis & troubleshooting guide',
      kw: ['error', 'failure', 'diagnosis', 'troubleshoot', '400', '401', '403', '429', '500', '503', 'network', 'detail', 'status code', 'error', 'diagnosis'],
      body: [
        { type: 'p', text: "When a model errors, Nianyu runs a structured diagnosis combining the provider-returned **detail** and the HTTP status code, trying to answer four questions: what happened, why it happened, what to do about it, and when it might recover." },
        {
          type: 'ul',
          items: [
            "**detail takes precedence over the status code**: for example, a 403 that also returns “insufficient balance” is classified as a quota problem rather than a permissions problem.",
            "Expanding the error bubble shows the answers to all four questions; Settings → Error log can also break down counts by diagnosis type and open the full guide.",
          ],
        },
        { type: 'diagnosis' },
      ],
    },
    {
      id: 'guide-roles',
      title: 'Character management',
      kw: ['character', 'persona', 'companion', 'avatar', 'contacts'],
      body: [
        { type: 'p', text: "Create and manage your virtual characters in “Contacts”." },
        {
          type: 'ul',
          items: [
            "Each character can bind its own model, avatar, persona and voice.",
            "Start a direct chat from Contacts; characters can also join group chats.",
          ],
        },
      ],
    },
    {
      id: 'guide-tutor',
      title: 'Nian (built-in tutor)',
      kw: ['nian', 'built-in', 'tutor', 'assistant', 'built-in card', 'undeletable', 'helper', 'mentor'],
      body: [
        { type: 'p', text: "Three **built-in character cards** are injected automatically on first launch, and “**Nian**” is the built-in **tutor**:" },
        {
          type: 'ul',
          items: [
            "**Works out of the box**: no character-card import, no persona setup — just click “Chat” in Contacts. Nian's built-in teaching knowledge base refreshes automatically on upgrade (official text is overwritten; your chat data and runtime state are kept).",
            "**Cannot be deleted**: built-in cards are protected — the delete button is grayed out in Contacts and the backend also rejects delete requests; reset operations like “Clear all data” will not wrongly resurrect a deleted built-in card either.",
            "**Settings locked, world book bound**: Xiaonian's character-card settings cannot be edited (the Edit button is grayed out in Contacts and the backend rejects saves). She is permanently bound to the \"Nianyu Usage Guide\" world book — the binding cannot be changed, and the built-in teaching world book cannot be edited or deleted; it refreshes automatically with app upgrades.",
            "**Feature limits (disabled items)**: in a Nian chat the following are unavailable — proactive messages, random events, scene illustration, bond/relationship judgment, web search, image/video generation, Storyline (toggle/nodes/forks), long-memory injection and auto extraction, and AI memory summaries; the corresponding tool entries are hidden in the chat UI, and the backend also blocks them as a fallback.",
            "**Retained abilities**: normal chatting identical to regular characters, base context (world book / rules), quick memory, voice reading (TTS), the mood system, and manual Moments posting all work normally.",
            "The other two built-in cards (male/female sample characters) behave like ordinary characters and are equally undeletable.",
          ],
        },
      ],
    },
    {
      id: 'guide-chat',
      title: 'Chat & group chat',
      kw: ['chat', 'group chat', 'mention', 'speak', 'chat', 'group', 'image', 'web', 'search', 'quote', 'back to bottom', 'model switch', 'follow character', 'chat model', 'rollback'],
      body: [
        { type: 'p', text: "A direct chat is a conversation with one character; a group chat holds several characters, with the speaker decided by a director model, round-robin, or @ mentions." },
        {
          type: 'ul',
          items: [
            "Supports multi-image combined sending (album bubble), image-to-image and video generation from a picture, and web search (result bubbles and [n] citation markers stay clickable after restart).",
            "**Images render inside the bubble** (v3.0.1-beta.4): **sending images without any text** also displays them properly, instead of getting stuck on the “replying” loading animation.",
            "**Can the model see the image?** (v3.0.1-beta.4): images are sent to the model directly as multimodal `image_url`, but the model must **support vision input**. When no **vision model** is configured and the current model does not support image input, the app explicitly says “the current model cannot see images” and has the model ask the user what the picture shows — **it never guesses or invents**. To make the model truly read images, set a vision model in “Model management”.",
            "**Drag-and-drop images**: drag image files from Explorer straight onto the input area and release to add them to the pending list (equivalent to the 📷 button; works in both the main-window and mini-window input areas); unsupported file types are flagged and ignored. Dropping onto any other blank area of the window triggers “Quick import”.",
            "**Model tag**: the currently active model shows to the right of the character name in the title bar; **click to toggle between “API config name / actual model name”** (a global preference). The tag updates immediately after you switch the chat model. The model tag above bubbles has been removed; model info now lives only in the title bar.",
            "**Per-chat model switch (direct chats only)**: in the “More actions” menu you can check “Follow character (or default) model” — when checked, this chat uses the model bound in the character editor (or the default model if none) and it cannot be changed; uncheck to pick another model **for this chat only** (other chats of the character are unaffected). The picker list is scrollable and fuzzy-searches by API config name / model name; clicking a search result jumps there and flashes a highlight.",
            "Long conversations automatically show a “⬇ Back to bottom” button; message recall / rollback / forward / quick memory are supported. **You can freely scroll up to read history while the model is replying** — auto-follow only happens when the view is already at the bottom; scrolling up stops following (scroll back to the bottom or click “⬇ Back to bottom” to resume).",
            "**Rollback** deletes every message after that one, **all memories after that point** (manual or automatic, hand-edited or purely written), and **that character's Moments posts after that point** (liked or favorited or not). “Edit & resend” follows the same logic.",
            "**Storyline node cleanup on rollback (fixed in v2.3.90)**: rollback still deletes story nodes (**including the one for the rolled-back message itself**); **clearing the current conversation** now also deletes all story nodes of that chat, and deleting the whole conversation does the same — previously only messages were deleted while nodes remained as “orphans” (the marked message no longer exists, the sidebar entry will not open, and rollback could never reclaim them). **Existing orphan nodes are reclaimed once on next startup** (the console prints the reclaimed count; nodes not linked to any message are always kept, idempotently, without duplicate writes). Also fixed: **“backfilled nodes” being wrongly deleted** — a node's timestamp records **the moment of marking**, not the message time, so marking an old message long after no longer gets mis-cleaned by time; linked nodes are now matched precisely by message during cleanup.",
            "Streaming output has a three-level hierarchy: a global toggle in Settings, an independent toggle in the model editor, and a 🌊 button in the chat UI showing the effective value for this conversation.",
            "Pseudo-streaming (optional): with “Pseudo-streaming output” enabled in Settings, the reply body no longer appears character by character in real time (reasoning still streams live); after the whole reply finishes generating, it is revealed progressively character by character at a fixed interval. The interval is adjustable, 0.05–1 s/character, default 0.2 s. This is purely a front-end presentation effect — the real request path is unchanged, and it works in both the main and mini windows at the same time.",
          ],
        },
        { type: 'h', text: 'Right-click actions on message bubbles' },
        {
          type: 'ul',
          items: [
            "**Start new conversation from here**: right-click any message bubble → “Start new conversation from here” to spawn a new conversation starting at that message (the original conversation is untouched); memories up to that message are copied by default and memory isolation begins; messages still generating cannot be fork points.",
            "**Select text to copy**: right-click a bubble → “Select text to copy” to open a text box; drag to select, then click “Copy selection” to copy it, or copy everything if nothing is selected.",
            "**Resend**: when no AI reply arrives for a long time after sending, or after interrupting the AI mid-output, a “Resend” button appears below the bubble; one click resends that message (debounced while generating, so no accidental double taps).",
          ],
        },
      ],
    },
    {
      id: 'guide-worldbook',
      title: 'World book',
      kw: ['world book', 'worldbook', 'lore', 'background', 'lorebook', 'setting'],
      body: [
        { type: 'p', text: "“Library → World book” manages world-setting lore, injected into conversations by keyword or permanently. (v3.0.56: the Library is now a standalone full page, no longer a centered popup; clicking blank space or pressing Esc does not navigate away — only the left sidebar changes view.)" },
        {
          type: 'ul',
          items: [
            "Supports applying to a specific chat (per-chat override; priority: chat > character > global default).",
            "Supports drag-to-reorder (display order only) and SillyTavern / NAI lorebook import.",
          ],
        },
      ],
    },
    {
      id: 'guide-quickimport',
      title: 'Quick import',
      kw: ['drag', 'drop', 'quick import', 'import', 'character card import', 'plugin import', 'rule import', 'world book import'],
      body: [
        { type: 'p', text: "Drag files from Explorer straight onto any blank area of the app window and release — the type is recognized and imported automatically, with no need to walk through a file picker." },
        {
          type: 'ul',
          items: [
            "Supported: SillyTavern PNG character cards (the image becomes the avatar and the card is created directly), character-card JSON, and world book / rules / plugin manifests (auto-detected, compatible with SillyTavern / NovelAI / OpenAI ai-plugin formats).",
            "Zone logic: dropping onto the **chat input box** = add pending images (no import); dropping anywhere **else in the window** = quick import. Up to 20 files per drop, each imported independently without affecting the others.",
            "Results arrive as toasts: success shows the type and count; each failure explains its own reason (e.g. “not a character-card PNG”, “unsupported file type”, “failed to read file”).",
          ],
        },
      ],
    },
    {
      id: 'guide-memory',
      title: 'Memory system',
      kw: ['memory', 'memory', 'extract', 'isolation', 'forget'],
      body: [
        { type: 'p', text: "AI can distill long-term memories from conversations automatically, and you can also add them manually." },
        {
          type: 'ul',
          items: [
            "Memory isolation (on by default): the same character keeps separate memories per chat.",
            "Memory quick search (v2.3.89): the search box at the top of the panel filters memories by content / chat / source / time, with previous / next jumps, highlighted positioning, and one-click open for editing.",
            "**Search highlighting is WYSIWYG (v2.3.90)**: the search scope already includes source / chat name / time, and hits now also highlight **the source badge, chat-name badge and date chip** (previously only the body was highlighted) — the visual treatment matches the body, so every searchable field visibly shows its hits.",
            "Random-event choices are written into memory together with the event; recalling/deleting the linked message cleans up the memory in sync.",
            "Memory ownership: every memory hangs under a **character** and carries a marker for “which chat it came from” — auto-extracted / manually summarized / random-event memories belong to “this chat” (memory isolation applies), while long-press quick memory, image memories, and manual additions in the memory panel are **character-level shared memories** (readable by every chat of that character that has long memory on).",
            "**Rollback cleans up too**: rolling back to a message deletes that chat character's memories after that point (manual or automatic, hand-edited or purely written) and its Moments posts after that point (liked or favorited or not); the deleted counts are shown in the notice.",
          ],
        },
      ],
    },
    {
      id: 'guide-asr',
      title: 'Voice input (ASR)',
      kw: ['voice', 'recording', 'recognition', 'asr', 'input', 'wav'],
      body: [
        { type: 'p', text: 'Click the voice button on the input box to start recording; release to transcribe. By default it uses the offline speech recognition bundled with the installer (tinyasr · Chinese): no API key, no network needed — recordings are transcribed locally and never uploaded.' },
        {
          type: 'ul',
          items: [
            '“Settings → Model management → Speech recognition engine” switches between the built-in offline model and a custom ASR API at any time; picking “Use as active” on an API config switches automatically. Users who already configured an ASR API keep the API engine after upgrading.',
            'The built-in model outputs Simplified / Traditional Chinese (“Built-in model language”); the custom API engine uploads wav (16 kHz mono) by default for best compatibility.',
            'The built-in model is warmed up while recording; transcription usually finishes within ~1 second after release. The model ships with the installer (Apache-2.0, see README for attribution).',
          ],
        },
      ],
    },
    {
      id: 'guide-tts',
      title: 'Voice reading (TTS)',
      kw: ['voice', 'reading', 'read aloud', 'tts', 'voice', 'character', 'pause', 'resume', 'replay', 'global toggle'],
      body: [
        { type: 'p', text: "After filling in a dedicated TTS API in voice settings, reading is available: right-click any bubble with text and choose “Read aloud”, or turn on “Global auto-read” to play AI replies automatically." },
        {
          type: 'ul',
          items: [
            "**Global toggle**: the 🔊/🔇 button in the chat title bar switches global TTS in one click (inside the drawer menu in the mini window); when off, bubbles no longer show the read button and auto-reading stops.",
            "**Play / Pause / Resume**: while reading, the play button becomes ⏸ — click to pause; click again for ▶ to continue from where it stopped (no re-synthesis). Click ⟳ nearby to replay — it reuses the already-synthesized audio instead of regenerating.",
            "**Regenerate speech**: only right-click the message → “Regenerate speech” ignores the cache and re-synthesizes (normal play / replay always hits the cache and costs nothing).",
            "Multi-protocol auto-detection (routed by Base URL): native OpenAI / OpenAI-compatible gateways, MiniMax, ByteDance Volcano Voice 1.0, ByteDance Volcano Voice 2.0 and BytePlus, Google Gemini, ElevenLabs, Fish Audio, Azure Speech, AWS Polly, Tencent Cloud, Baidu, Alibaba qwen-tts, Cartesia.",
            "The “Adapted TTS providers” list in Settings enumerates every supported protocol and marks whether it natively supports speed / pitch, whether it offers a voice-list endpoint, and whether it separates domestic and international sites; the list grows in step as new providers are added.",
            "Domestic / international sites: MiniMax (api.minimaxi.* ↔ api.minimax.io), ByteDance Volcano and BytePlus, Azure (global ↔ China 21Vianet), Tencent Cloud (mainland ↔ tts.intl), Alibaba Bailian (mainland ↔ Singapore ↔ US) and AWS Polly (global ↔ China) are all dual-adapted — the site is chosen automatically from the Base URL domain, and the two sites generally need their own API Keys.",
            "Voice lists are fetched automatically from the provider's API; providers without a list endpoint accept manual entry — the app ships with no built-in voice/model catalog, and synthesis with an empty voice gives a clear prompt to fill one in.",
            "Speed / pitch are sent as the provider's native parameters (no front-end time-stretching, no voice change). Speed 0.5–2.0×, pitch −12 to +12 (approximate semitones). Whether they work depends on the protocol — MiniMax, Volcano, Azure and Baidu support pitch; OpenAI, Tencent Cloud, Alibaba, ElevenLabs, Fish Audio, Cartesia etc. support speed only; Gemini and AWS Polly support neither. Character-level override is available; empty falls back to global.",
            "Speed / pitch are part of the reading cache key: changing them triggers re-synthesis, never reusing stale cache.",
            "ByteDance / AWS Polly / Tencent Cloud / Baidu need dual credentials in the API Key field as `ID:Secret` (ByteDance: AppID:AccessToken).",
            "The reading scope is optional: dialogue / narration / character thoughts (“…” marks thoughts), default dialogue only. Synthesized audio is cached and reused automatically; repeated reading consumes no tokens (can be disabled in settings).",
            "“Per-character voice configuration”: set Base URL / Key / model / voice / speed / pitch for each character; empty fields fall back to global.",
          ],
        },
      ],
    },
    {
      id: 'guide-minichat',
      title: 'Mini chat window',
      kw: ['mini window', 'mini', 'mini', 'quick', 'miniwindow', 'drawer', 'model switch', 'chat model'],
      body: [
        { type: 'p', text: "The mini window is an independent compact chat window, summoned from the tray or a hotkey; closing only hides it, it does not quit." },
        {
          type: 'ul',
          items: [
            "Feature parity with the main window: multi-image, voice, TTS, web search, streaming toggle, etc.",
            "The mini window shares the same settings and data as the main UI, synchronized in real time.",
            "**Model switching**: the mini window's “drawer menu” has the same switch as the main window (direct chats only) — check “Follow character (or default) model”, or uncheck to switch the model for this chat only. Both ends share one implementation with real-time state sync (switch in either window and the other follows immediately).",
            "**Global TTS toggle**: the drawer menu also offers 🔈/🔇 for a one-click global voice toggle, synced with the main window.",
          ],
        },
      ],
    },
    {
      id: 'guide-image',
      title: 'Image generation & scene images',
      kw: ['image generation', 'drawing', 'image', 'image', 'text-to-image', 'scene image', 'status notice', 'generating', 'generation failed', 'image ready', 'moments image', 'moments video', 'generation started'],
      body: [
        { type: 'p', text: "Fill in a dedicated image-generation API in the “Image generation” settings to call text-to-image in conversations." },
        {
          type: 'ul',
          items: [
            "Image generation is fully decoupled from model configuration, with its own Base URL / API Key.",
            "A character's avatar can be used as a reference image; asynchronous scene illustration is supported.",
          ],
        },
        { type: 'p', text: "**Async scene-image status notices (three states; effective in both the main UI and the mini window)**:" },
        {
          type: 'ul',
          items: [
            "**Generating**: while you are viewing that conversation, a lightweight status bar “Generating…” appears in it, with a breathing dot and elapsed seconds; it disappears automatically on completion or failure. **Since v2.3.88**: if you are **not** in that conversation at that moment, a “Generation started” notice card also pops up once so you know immediately (when you are viewing the conversation, only the status bar shows — no extra popup, and never two notices on screen at once).",
            "**Image ready**: an in-app toast appears while you are viewing that conversation; when the app is in the background (both windows hidden/minimized) or you are looking at another conversation, a notification card appears at the top-right labeled “Image ready”.",
            "**Generation failed**: **reminds exactly once**, choosing the method by what you were doing — viewing that conversation: a red in-app toast with the reason; in another chat, or with the app in the background: a “Generation failed” card. Except for the tray “Silent mode”, nothing is ever fully silent.",
            "Notices fire only when generation **truly starts**: if the scene is judged not to need an image, is throttled by the minimum interval, the conversation has it disabled, the image API is unconfigured, or you declined the pre-generation prompt, everything stays silent.",
            "**Switching chats leaves no residue**: while waiting for an image in chat A and switching to B, B never shows “Generating…” — the status bar belongs only to the conversation that is really generating.",
            "**120-second timeout fallback**: if the image API stops responding, the status bar disappears automatically after at most 120 seconds — it never hangs forever.",
            "**60-second cooldown after failure**: after a failure, the same conversation neither retries nor repeats the error for 60 seconds, avoiding repeated disturbance and hammering the image API during outages.",
            "One result, one notice: the in-conversation toast and the background card never stack (true for success and failure alike).",
            "**Success and failure notifications are equally strong**: all three states (started / succeeded / failed) follow the same rules — all windows hidden: a **notification card**; windows visible and you are viewing this conversation: an **in-conversation toast** (the started state is the status bar); windows visible but you are viewing **another** conversation: a **notification card**. Except for the tray “Silent mode”, nothing is fully silent.",
          ],
        },
        { type: 'p', text: "**Auto image / video attachment for Moments — status notices (new in v2.3.88)**:" },
        {
          type: 'ul',
          items: [
            "In earlier versions, image / video attachments when AI auto-posted to Moments were **completely silent** — no feedback while generating, no notice on success, failures swallowed internally; you only saw a Moments post missing its image. Since v2.3.88 both have **three-state notices** (generating / ready / failed).",
            "**Each state reminds exactly once**, with the same rules as async scene images: sitting on the **Moments page** shows an in-app toast; on another page or with the app in the background, a notification card appears (labeled “Moments image generating / ready / failed” etc., never stacking with the toast).",
            "**Notices only fire when generation truly starts**: if the post needs no image, you declined “ask me before auto-generating”, the API is unconfigured, or the corresponding toggle is off, no notice of any kind appears.",
            "**Failures are always reported**: when the image fails, the Moments post degrades to text-only as before (existing behavior unchanged, publishing not blocked), but you additionally get a notice: “Image failed: reason”. Same for videos.",
            "Failure reasons come in two kinds: if the API throws, the exception message is shown (auto-truncated when too long); if the API returns normally without a usable image / video, the notice says “the API returned no usable image / video”.",
            "Silent-mode behavior is unchanged: no background cards; the in-page toast on the Moments page is UI feedback and is unaffected.",
          ],
        },
      ],
    },
    {
      id: 'guide-video',
      title: 'Video generation',
      kw: ['video', 'video generation', 'video', 'progress', 'bubble'],
      body: [
        { type: 'p', text: "After a video generation is invoked, a draggable floating progress bubble appears at the bottom-right of the UI." },
        {
          type: 'ul',
          items: [
            "The backend auto-detects “task-style” APIs (polling every 3 s) and “instant-return” APIs; the bubble retracts automatically on completion.",
            "(v3.0.27) Before generating you can set a name, aspect ratio (width x height, each 64–4096, default 1280x720) and duration (5 / 10 / 15 s). The name only affects the local file name, not the chat message title.",
            "(v3.0.27) Clicking ✕ on the progress bubble dismisses it immediately and later progress will not bring it back; it can still be closed after dragging, and the floating ball stops in sync. Closing only closes the UI — the video still saves to disk and is inserted as a message.",
            "Video messages render with an embedded player and play directly; requires a dedicated API configured in the “Video generation” settings.",
          ],
        },
      ],
    },
    {
      id: 'guide-moments',
      title: 'Moments',
      kw: ['moments', 'posts', 'like', 'favorite', 'moments', 'video'],
      body: [
        { type: 'p', text: "Moments is a social feature: characters can auto-generate posts (with images/video) that you can interact with." },
        {
          type: 'ul',
          items: [
            "Supports AI-driven post generation, likes, favorites, and relationship-value judgment.",
            "Each character can set a daily cap on automatic posts.",
          ],
        },
      ],
    },
    {
      id: 'guide-random',
      title: 'Random events',
      kw: ['random event', 'event', 'choice', 'affinity', 'random', 'event'],
      body: [
        { type: 'p', text: "Event popups trigger randomly during chats, and you choose the direction." },
        {
          type: 'ul',
          items: [
            "Choices affect affinity and character mood; mood changes transition smoothly.",
            "Your choice is written into character memory together with the event (unpicked options are not written), following memory isolation.",
          ],
        },
      ],
    },
    {
      id: 'guide-observer',
      title: 'Observer mode (match)',
      kw: ['observer', 'match', 'public feed', 'private', 'observer'],
      body: [
        { type: 'p', text: "Group chats can enable Observer mode: two isolated feeds — a public channel and the observer's private window." },
        {
          type: 'ul',
          items: [
            "Configurable memory freeze, public/private memory writes, and emotion simulation toggles.",
            "The statistics screen shows the match's emotion trajectory.",
          ],
        },
      ],
    },
    {
      id: 'guide-proactive',
      title: 'Proactive messages (classic timer / NHPP smart scheduling)',
      kw: ['proactive', 'message', 'idle', 'idle', 'nhpp', 'bayesian', 'do not disturb', 'follow-up', 'timer', 'waiting for reply', 'await reply', 'cooldown', 'frequency adaptive', 'adaptive', 'ema', 'raise frequency', 'lower frequency', 'interval'],
      body: [
        { type: 'p', text: "Settings offers a choice of two: the classic timer (original mechanism) or NHPP smart scheduling, independent of each other." },
        {
          type: 'ul',
          items: [
            "Classic timer: fixed/random interval timing, with per-chat toggles and cooldowns.",
            "NHPP: time-of-day intensity modeling + learns your ideal frequency from your responses (active replies raise it, long ignoring lowers it) + fatigue protection + do-not-disturb window + targeted follow-ups (mention “a meeting / dinner” and get one follow-up at the right time) + daily cap.",
            "NHPP data is stored in a separate proactive-nhpp.json and does not touch chat data.",
          ],
        },
        { type: 'p', text: "**Active life behaviors (v3.0.31, enhanced in v3.0.32)**: beyond proactively messaging you, characters can act like people with their own rhythm — illustrating a scene proactively when it changes markedly, posting to Moments from their life state, and experiencing random small events. All three have independent toggles and an “activeness” slider in “Settings → Proactive messages” (higher = more frequent; off = fully stopped)." },
        {
          type: 'ul',
          items: [
            "**Character-level configuration (v3.0.32)**: in “Edit character → Proactive behavior (this character)”, each character can independently set the toggles, activeness, frequency, cooldown minutes, daily cap and model for all three behaviors; unset means inherit global, and “Restore inheritance” returns to global. Changes apply immediately, no restart needed. Deleting/copying/importing/exporting characters carries these configs along.",
            "**Independent model routing (v3.0.32)**: globally, each behavior can have a default model (follow system default / a specific model); characters can override. If the specified model fails, it degrades to the default model with the reason logged; if nothing is usable, the behavior is safely skipped. All calls go through the existing request queue and model configuration — no extra parallel requests.",
            "**Capability-probe integration (v3.0.32)**: model capabilities distinguish “supported / unsupported / unknown / not yet testable”, recording the judgment source (measured / metadata / declared) and confidence; a name is only a hint, never evidence of support. Deep/paid capabilities need explicit enabling; unknown capabilities are never treated as supported.",
          ],
        },
        {
          type: 'ul',
          items: [
            "**Scene illustration**: triggered primarily by scene changes (e.g. bedroom → beach, day → night, a special plot beat) — not every turn, and no repeats while the scene is unchanged; turning it off returns fully to the old mechanism.",
            "**Moments**: even if you are not messaging, a character may share a bit of daily life based on its life state — never echoing your private chats or exposing your private information.",
            "**Random events**: fired by independent opportunities, balancing contextual plausibility with cooldown dedup; they are delayed while you are chatting continuously to avoid interruption. The old manual “Random event” usage is unaffected.",
            "All three behaviors share global coordination and will not spam one after another in a short window; decision logs are viewable in debug. Everything runs locally — no uploads, no extra model API calls.",
          ],
        },
        { type: 'p', text: "**Wait for your reply before the next message (v2.3.92, on by default, applies to both mechanisms)**: after a proactive message is sent, if you never reply, **the next proactive message is not sent** until you reply." },
        {
          type: 'ul',
          items: [
            "**Classic timer: true freeze** — during the wait, the timing base is **genuinely frozen** (not a naive skip that piles up the countdown), and after you reply it **re-times from zero**, so one reply is never instantly followed by a make-up message.",
            "**NHPP: candidates stay put** — during the wait nothing is resampled or postponed; after you reply, scheduling resumes naturally.",
            "**Targeted follow-ups obey the same gate** — otherwise the “wait for reply” could be bypassed by follow-ups. The waiting state is per chat.",
            "**Threshold count**: the number box beside the toggle sets N = start waiting after N proactive messages have been sent; 9999 (the maximum) = the wait feature is off.",
            "Since v2.3.92 this toggle has **moved from the classic-only settings block to the shared area next to the master switch** — previously it vanished entirely when switching to NHPP; now it is visible and usable under both mechanisms. Off means free triggering by interval/random time.",
            "**Known limitation**: after an app restart, the NHPP side can restore the waiting state from existing feedback records (with 4-fold consistency checks to avoid a permanent stall); but users who have only used the classic timer lose the waiting state on restart, and **one make-up message may be sent**.",
          ],
        },
        { type: 'p', text: "**Adaptive frequency (v2.3.92, on by default, NHPP only)**: Settings → Proactive messages → “Adaptive frequency”." },
        {
          type: 'ul',
          items: [
            "It models **your reply intervals** with an EMA (exponential moving average, factor 0.3): **the faster you reply, the more it raises frequency; the slower (or never) you reply, the more it lowers it**, scaled and clamped between **0.5× and 1.5×**.",
            "The existing Bayesian learning over “respond / ignore / negative tone” is **kept unchanged**; this release adds the previously recorded-but-unused “reply interval” dimension and fills the 30-minute blind spot (even instant replies can raise frequency immediately).",
            "Off keeps a fixed frequency.",
          ],
        },
        { type: 'p', text: "**Also fixed (v2.3.92)**: when a targeted follow-up failed to send it was previously **lost forever**; now a failure returns it to the candidate pool and retries 15 minutes later." },
      ],
    },
    {
      id: 'guide-mcp',
      title: 'MCP tool extensions',
      kw: ['mcp', 'tools', 'server', 'tool', 'protocol', 'extension'],
      body: [
        { type: 'p', text: "“Settings → Model management → MCP servers” connects MCP (Model Context Protocol) servers." },
        {
          type: 'ul',
          items: [
            "Fill in a name, launch command and arguments (e.g. npx -y @modelcontextprotocol/server-filesystem <path>) and view connection status and tool lists in real time.",
            "Tools are injected only into models whose capability detection confirmed tool-calling support; non-streaming requests run multi-round tool calls automatically.",
          ],
        },
      ],
    },
    {
      id: 'guide-skill',
      title: 'Skills',
      kw: ['skill', 'skill', 'skill pack', 'skill.md', 'frontmatter', 'injection', 'manual', 'scope', 'scope', 'global', 'role binding', 'chat binding', 'script', 'no execution', 'built-in', 'default skill', 'love strategist', 'goutoujunshi', 'built-in badge', 'restore built-in'],
      body: [
        { type: 'p', text: "**Settings → Plugins → “Skills” below** (you can also search “skills” in the settings search box to jump straight there). A skill is an extra **instruction manual** for the AI: import a `.md` file in `SKILL.md` form and it enters the system prompt as an “available skills” section, with the AI following its text when the situation matches." },
        { type: 'p', text: "**Default built-in skill: Love Strategist (`goutoujunshi`, since v2.3.93, no manual import needed).** Nianyu ships with this default skill — **it is in the skill list as soon as installation completes**, no import action required. It carries a purple “**Built-in**” badge and its source column reads “**Bundled with Nianyu**”, so you can tell at a glance that you did not import it. It is **enabled by default** (`scope: global`, effective in every conversation), **can be switched off anytime** (every skill has its own enable/disable toggle; disabled means the whole section is not injected, saving tokens), **and can be deleted** — after deletion and a restart it will **not reinstall itself**; the settings page lists “built-in skills you deleted”, and one click restores it (keeping your previous enabled state). Its content is romance coaching and emotional support: analysis and phrasing advice for crushes, ambiguity, courtship, chat-log/screenshot analysis, dates, defining the relationship, multiple suitors, conflicts, coldness, imbalanced investment, breakups, reconciliation, infidelity, marriage or family issues. Source: public repository `shengjidaguai-china/goutoujunshi` (**MIT licensed**)." },
        { type: 'p', text: "**Open-source notice:** “Love Strategist” originates from the public repository `shengjidaguai-china/goutoujunshi`, original author / copyright holder `powerycy`, released under the **MIT License** (`Copyright (c) 2026 powerycy`). Nianyu **takes only its SKILL.md body text** for prompt injection (no `scripts/`, no bundled `references/`), possibly with adaptations; Nianyu **does not claim original authorship of that content**. As MIT requires, its copyright notice and full license text are kept with the software (see the “Open-source notices & copyright” section of the user manual)." },
        { type: 'p', text: "**Only the main SKILL.md was imported — two more points must be crystal clear:**" },
        {
          type: 'ul',
          items: [
            "Root `SKILL.md` → ✅ **imported**; it is the built-in skill above (body measured at 3,600 characters, untruncated).",
            "The `scripts/` directory (14 scripts) → ❌ **not imported and never executed**. Nianyu skills are pure prompt injection — they cannot read or write files or execute commands (see the security boundary below).",
            "The `references/` knowledge-base directory → ❌ **not packaged** (too large). The `references/...` paths in the body's “load on demand” table are just **reading-suggestion text from the upstream original**; those files do not exist on your machine — the skill still works normally, just without that set of companion knowledge files.",
          ],
        },
        { type: 'p', text: "**Version-upgrade policy for built-in skills (your edits are never lost)**: when an upgrade ships a new built-in body, it is handled according to “did you touch it” — **if you never edited the body** (only toggled/filtered), it **silently refreshes** to the new version without interruption; **if you edited the body** (or changed the source), **your version is kept and never overwritten**, with a notice in the list: “A newer version of this built-in skill is available; your edited content was kept”. Only clicking “Restore built-in version” replaces it (your enabled state is kept)." },
        { type: 'p', text: "**⚠️ Security boundary: skills are pure prompt injection and execute no scripts (built-in skills included).** Skills **cannot read or write files, cannot execute commands, cannot access the network**. If a skill package declares any of the 14 script-related fields such as `scripts` / `exec` / `command` / `run` / `hook` / `bin` (case-insensitive), it is **blocked at the data layer**, the UI shows “script fields ignored”, and **the script content never enters storage records or the prompt**. The skill layer has **no** “allow script execution” switch, and none is planned — for real execution ability, use MCP tool extensions." },
        { type: 'p', text: "**In-conversation status strip removed (v3.0.40)**: Nianyu skills are **pure prompt injection** (the body goes into the system prompt) with **no runtime “function call” events** and no script execution. v3.0.1 once showed a Skill injection status strip under AI bubbles; since v3.0.40 that strip and its copy are fully removed, and such notices no longer appear in the conversation UI. Skill injection itself is unaffected: enabled skills whose scope matches the chat still enter the system prompt as usual, and can be reviewed and toggled in the settings skill list." },
        { type: 'p', text: "**Skill package format**: a single `.md` file, or a directory containing `SKILL.md` (**you must select the file manually**; it is not auto-located). The file starts with a YAML frontmatter (wrapped in `---`), followed by the body that is injected to the AI as instructions:" },
        {
          type: 'ul',
          items: [
            "`name` (required), `description` (required, **the AI's sole basis for deciding when to trigger the skill** — write clearly “in which situations it should be used”), `scope` (`global` / `role` / `chat`, default global), `roleId` (required when scope=role), `chatKey` (required when scope=chat, format `type:ID`), `version` (optional).",
          ],
        },
        {
          type: 'ul',
          items: [
            "**Scopes and conflict priority**: global applies everywhere; role binds to one character; chat binds to one conversation. On conflict, **chat > role > global**.",
            "**Injection position (protects the persona)**: the skill section is inserted **after the character persona and before group-chat rules** (injected in both the direct and group chat pipelines) — so skill text cannot override the character's personality as “later instructions”; group-chat constraints (speak only as a given identity, never speak for others) remain the last word. With an empty skill list, the whole section is skipped (saving tokens).",
            "**Import & management**: “Import skill file” opens the **system file dialog** (arbitrary path input is not accepted); each skill has an **enable/disable** toggle for temporary muting; **re-importing the same name and scope counts as an overwrite upgrade** (the version can update). Entries with the “Built-in” badge are in the list from installation and can likewise be toggled, deleted, and restored in one click; if you imported your own skill with the same name as a built-in one, the built-in **yields** to yours and is not injected twice.",
            "**Validation**: missing frontmatter / missing name / missing description / invalid scope / missing roleId / missing chatKey / empty body / oversized file (>60,000 characters) are all rejected with an error; a body over **20,000 characters is truncated** with a notice.",
            "**Storage**: a separate `skills.json` (main-process userData directory), **not written into store.json**, keeping skill assets out of the main chat data; **deleting that file uninstalls the skill layer entirely**.",
            "**Not yet supported**: skill body preview, auto-locating SKILL.md in directory packages, conflict detection between skills, backups overwriting skills.json, changing scope after import (delete and re-import instead), and the built-in skills' `references/` knowledge files (**deliberately not packaged**: too large, and Nianyu never executes skill scripts).",
          ],
        },
      ],
    },
    {
      id: 'guide-appearance',
      title: 'Themes & appearance',
      kw: ['theme', 'appearance', 'frosted glass', 'corner radius', 'transparency', 'cursor', 'font', 'theme', 'animation', 'motion', 'advanced animation control', 'three levels', 'all on', 'all off', 'custom level', 'custom', 'group', 'per item', 'individual', 'level', 'tutorial highlight', 'typewriter', 'streaming', 'preset', 'tone', 'contrast', 'sound'],
      body: [
        { type: 'p', text: "Multiple themes (with a frosted-glass custom background), global font/size, corner radius and bubble opacity, and input-box colors." },
        {
          type: 'ul',
          items: [
            "Dynamic cursor (redone in v2.3.126): consistent across the main window, mini window and floating ball. The glyph is DOM-rendered and **follows the pointer precisely** (the glyph you see is exactly where clicks land, zero delay); the trail and **particle drag effects** can be toggled separately; **upload a custom image** (≤128px transparent PNG) to replace the default cursor; the **click point (hotspot)** is stored as ratios (0–1) and fine-tuned live by dragging the red dot in the preview; moving the mouse out of the app instantly restores the native cursor, and back in restores the dynamic one. When the mouse hovers over the floating ball, the covered main/mini window only hides its own glyph while **the native cursor stays suppressed**, so “floating-ball dynamic cursor + underlying native cursor” never double-shows (fixed in v3.0.21).",
          ],
        },
        { type: 'p', text: "**Animation controls (three-way radio: All on / All off / Custom, redesigned in v2.3.92)**: the motion level in Settings → Themes & appearance. **The old “checkbox master switch + master/per-item mutual exclusion” has been fully removed**; it is now a three-way radio." },
        {
          type: 'ul',
          items: [
            "**All on** (default): all UI animations and transitions play, unrestricted by any group.",
            "**All off**: every animation is disabled, improving smoothness on low-end machines.",
            "**Custom**: only the checked groups play animations; unchecked groups stay perfectly still.",
            "**Only the “Custom” level shows advanced animation settings** (15 group switches, each with an “Enable” checkbox + independent speed); “All on” and “All off” show no groups — group checkboxes do nothing in those two levels and would only mislead.",
            "Each group can be toggled and re-tuned alone — e.g. slow down or disable “Search panel open/close” without affecting other groups.",
            "The three levels are **mutually exclusive radios** — only one is ever active. The old hidden behavior where flipping one switch dragged the mode along is gone, as is the “per-item switches grayed out” state.",
          ],
        },
        { type: 'p', text: "**⚠️ The streaming typewriter animation is always on at every level (cannot be turned off)**: the character-by-character reveal of streaming / pseudo-streaming AI replies is **deliberately not a group** and **is never disabled by any of the three levels** — without it, text would flash in whole blocks, completely hiding the “outputting now” feel." },
        { type: 'p', text: "**Theme transition (v3.0.62+: unified 0.3s linear)**: switching between the 14 themes uses native CSS `@property` continuous color interpolation with a uniform 0.3s linear transition — about 18 frames at 60Hz and a maximum per-frame channel step of ≤14/255 (physical lower bound ceil(248/18)), so even large-span switches such as Warm Sand (sand) show no visible color banding. All pure-color tokens, including titlebar text and icons, are registered and interpolated together. Duration still scales with the global animation speed and remains under the three-way master control (All off, or Custom with the Theme group disabled, snaps instantly to the final color). Element-level hover/button feedback keeps its own original duration." },
        { type: 'p', text: "**Smoother theme switching (v3.0.71)**: a full pairwise audit of every token that differs between themes fixed the last two tokens without an interpolation path — the corner-radius tokens `--radius` / `--radius-sm` (Vibrant uses 18px/12px vs 10px/6px in the other themes, which previously made every panel corner snap instantly on a theme switch). Colors, gradient backgrounds, blur and corner radius now all interpolate frame by frame; rapid consecutive theme switches continue seamlessly from the current intermediate state instead of snapping; with animations disabled everything converges instantly." },
        { type: 'p', text: "**Effortless window dragging (v3.0.71)**: window dragging is now driven directly by the main process — the moment you grab the title bar, the main process polls the real cursor position every 8ms and moves the window itself (reusing the existing frame-coalescing and throttle channel), no longer depending on the renderer forwarding mouse events frame by frame: the window no longer freezes or teleports even when the UI is busy (AI reply rendering, animations, cursor effects). It stops on mouse release / window blur / pointercancel, with a 300ms heartbeat guard against runaway sessions; the renderer’s 1:1 tracking path remains as a fallback. The main window and mini window share the same fix, and no double writes occur during maximize-drag restore." },
        { type: 'p', text: "**v3.0.63 checkbox, tooltip and setup-wizard fixes**: checkmarks in all checkboxes use `--color-checkbox-check` derived to WCAG AA (≥4.5:1) so the tick is clearly visible across all 14 themes and custom accent colors (the floating-ball right-click menu remains correct). Hover tooltips on the main left sidebar are always placed to the right of the icon, vertically centered, and retract linearly. All tooltip arrows are derived from final geometry and dynamically aligned to the anchor center — no more 'target on the left, arrow pointing up'. The close '×' of the Welcome setup wizard now means close: with a model configured it closes silently; without one it closes and shows a bottom notice 'Please add at least one model config' that retracts linearly after 3 seconds under the animation master control, and the wizard will not reopen automatically. Settings persistence uses unique temp files plus Windows file-lock retry to avoid spurious EPERM error dialogs." },
        { type: 'p', text: "**v3.0.64 fixed near-anchor tooltips and full linear retract**: every hover tooltip uses a fixed direction per UI region (8px directly below top-toolbar buttons, to the right of left-nav icons, to the left of right-panel anchors, etc.) and never jumps away when another popup opens; arrows follow final geometry and align to the anchor center. All popups now have both linear pop-in and linear retract animations, unmounting only after the retract finishes. Theme switching in both the Welcome setup wizard and Settings uses the same 0.3s linear path (including blur and glass tokens), with no intermediate color jumps. At the four screen corners, the floating-ball quick-chat panel sits to the left of the ball (or right at left-edge corners) and the right-click menu sits above the ball (or below at top-edge corners), never pushing each other away. The Cyber Lime ball icon gains a mint outline and neon dots while keeping its original color tone." },
        { type: 'p', text: "**Panel & nested-menu linear animations (v3.0.53–v3.0.55)**: the main-window selected nav highlight, settings nav highlight, and settings search box now change in sync with the theme background; Advanced Settings expand/collapse, the Infrequent Chats folder expand/collapse, and the chat sidebar collapse/restore all use 0.28s linear animations registered in the Panel group under the three-way master control. Nested popups inside the “More” menu (World Book and chat model picker) retract first, then the parent menu retracts, with linear animations and no instantaneous disappearance." },
        { type: 'p', text: "**v3.0.56: Native controls redrawn + unified linear animations**: File picker (FilePickerModal, replaces native OS file dialog), tooltips (ThemeTooltip, replaces native `title=` attribute, migrated to `data-custom-title`), date/time picker (ThemeDateTimeInput, replaces native date/time input), and color picker (ThemeColorPicker) are all redrawn as custom controls adapted to 14 themes. **All popups now use unified `popupLinearIn/Out` linear animations**, with uniform speed `calc(0.16s * var(--anim-speed, 1))`, governed by the three-way master animation control (All on / All off / Custom) and animation groups; open/retract/expand/collapse all have linear transitions — nothing appears or vanishes instantly." },
        { type: 'p', text: "**The 15 individually switchable animation groups (visible only at the Custom level)**:" },
        {
          type: 'ul',
          items: [
            "① Panel expand/collapse (Storyline sidebar, message action bar, back to bottom)　② Context menus & dropdowns (@ mentions, the “more” dropdown, mini-window drawer and mask fade, chat model picker)",
            "③ Toasts & update banner (including desktop notification cards and their close buttons)　④ Message bubble elements (three AI icons, quote corner badge, error bubble, collapse bar, reasoning arrow)",
            "⑤ Loading & breathing indicators (typing dots, image-generation breathing dot, recording, **event countdown normal & urgent states**)　⑥ Progress bars　⑦ Request queue panel　⑧ Floating-ball window (**including ball drag-scaling and video-generation ring progress transitions**)",
            "⑨ Splash greeting　⑩ Dynamic cursor (including **blur-out on focus loss / fade-in on focus**)　⑪ Story node banner　⑫ Theme & general interaction (including **the toggle slider itself**, tooltips, settings-jump highlight, drag & quick-import masks, **random-event popup and mask**)　⑬ Custom scrollbars　⑭ **Search panel open/close** (the settings “recent searches” candidate panel and the message-find bar; open and retract are both linear animations)　⑮ **Tutorial highlight** (new group in v2.3.92): the tutorial's spotlight ring and tutorial card. **The highlight ring is an infinite-loop animation** and shows by default for new users on first launch — the most noticeable effect, hence its own group that can be switched off alone.",
          ],
        },
        { type: 'p', text: "**v2.3.92 catch-up**: 18 animations previously missed by the groups (they could not be turned off) are now all mapped into their groups, and the story node banner group's selector misalignment was fixed (it had registered a non-animated parent container)." },
        { type: 'p', text: "**Automatic mapping after upgrade (no manual work needed)**: old “per-item mode” → **Custom**; old master switch off → **All off**; everything else → **All on**." },
        {
          type: 'ul',
          items: [
            "**Scope**: the main window, mini chat window, floating ball and desktop-notification window — **four windows** — follow exactly the same rules, each judged independently without interference.",
          ],
        },
        { type: 'h', text: 'Glass themes & sound effects' },
        {
          type: 'ul',
          items: [
            "**Glass tone presets**: in Settings → Themes & appearance, the glass background (frosted glass / liquid aura) has a “Reset” button to the right of “Tone”, returning to the factory default white; below it, a row of preset palettes (Cloud White / Warm Coral / Mint Green / Lavender Purple / Peach Pink / Sky Cyan) recolors on click.",
            "**Automatic text contrast**: on glass themes, when the background brightens and text becomes hard to read, the glass base is automatically darkened; if that is still not enough, text flips to dark automatically. The toggle is “Settings → Appearance → Auto contrast adjustment” (on by default); theme changes / background changes / window stretching / opening menus all recompute it, and it works even with animations off.",
            "**Sound-effect themes**: at the top of the sound section in Settings, pick a “Sound theme” (Classic default + five packs: Aurora / Crystal / Woodfish / Bubble / Wind Chime, each covering all 6 sound classes) + “Lingyin” (the former “Custom (local sounds)”; factory default and on by default since v3.0.34; since v3.0.35 its 8 user-supplied files cover all 6 sound classes with no fallback to Classic), leaving existing user settings untouched. Clicking a theme name switches and previews it; each sound class can still import external files (priority: character custom > external file > theme pack > Classic default).",
          ],
        },
      ],
    },
    {
      id: 'guide-floatingball',
      title: 'Desktop floating ball',
      kw: ['floating ball', 'floating ball', 'ball', 'floating', 'unread', 'drag'],
      body: [
        { type: 'p', text: "The floating ball is an independent transparent always-on-top window for getting back to Nianyu anytime." },
        {
          type: 'ul',
          items: [
            "Left-click: open the main UI and clear unread; right-click: quit / close for this session / pin toggle.",
            "Hover to expand the quick chat panel (pin / drag order synced with the main UI).",
            "**Panel direction adapts**: ball on the left half → the panel opens rightward, right half → leftward (same vertically); bounds are checked before expanding and while dragging so the panel is never clipped by screen edges; collapse/re-expand use linear animations.",
            "**Collapse shrinks the window**: once the panel collapses, the window shrinks to just wrap the ball, and the former panel area overlaps other windows without interference.",
            "The unread badge shows the number up to 99, and “99+” beyond; the dynamic cursor matches the mini/main windows.",
            "**Right-click menu follows dragging**: after the ball's right-click menu pops, dragging the ball carries the menu along (in step, no jitter), and it stays at the new position when the drag ends.",
            "**Right-click menu avoids covering the ball (fixed in v3.0.35)**: placement avoids both the ball window and the panel window; when the ball hugs a screen edge, the menu prefers the opposite side; if no position avoids overlap entirely, it takes the one overlapping the ball least, always staying within the visible area.",
            "**Floating-ball tooltip removed (v3.0.62)**: no separate tooltip window any more; the quick-chat panel footer always shows 'Click the floating ball to open the main window', and the panel and right-click menu are mutually exclusive around the ball.",
            "**Near-corner / edge-anchored fixed layout (v3.0.65)**: the corner threshold is widened to 160px (25% of the work area on small screens), so near-corner positions such as hugging the right edge 20–60px below the top also use the fixed layout — menu above the ball for bottom corners, below for top corners, panel left of the ball for right corners, right for left corners; menu center ≤180px and panel center ≤420px from the ball center, zero overlap, never out of bounds, and the panel keeps pixel-identical bounds as the menu opens and closes.",
          ],
        },
      ],
    },
    {
      id: 'guide-characters',
      title: 'Desktop characters (desktop pets)',
      kw: ['desktop character', 'desktop pet', 'character window', 'illustration', 'live2d', 'vrm', 'glb', '3d', 'character pack', 'import character', 'click-through lock', 'pin character', 'bubble', 'autonomous behavior', 'character stage', 'cubism', 'pet', 'bind chat', 'interactive lines', 'model generation', 'unbound', 'floating ball', 'layering'],
      body: [
        { type: 'p', text: "“Desktop characters” puts a character on your desktop to keep you company: transparent, always-on-top, draggable, with breathing / blinking / idle motions and light wandering. **Only after a chat is bound** does it use the AI model to bubble up playful lines based on that chat character's persona — and all those lines are visible in the bound chat; one click jumps straight into it." },
        {
          type: 'ul',
          items: [
            "**On the desktop by default (since v3.0.1)**: the app **ships with desktop characters enabled**, including an original geometric placeholder character “Nian” (not any commercial character, containing no third-party assets). After launch you can see it on the desktop and drag, click, or right-click it right away. If you have never added a character, loading your data also auto-adds this “Nian” and enables the character window — **no manual action needed**.",
            "**Enable / disable (two switch layers)**: in the “🐾 Desktop characters” panel, the top “Show on desktop” is the **master switch** for desktop characters — turning it off retracts the whole character window (hiding all characters); or go via Settings → “Window & system” → “Desktop characters”. In the panel, **each character also has its own “Show” checkbox**, controlling only whether that one character appears on the desktop, independent of the master switch. So **one desktop can show multiple characters at once**: keep the master switch on and check “Show” for whichever characters should appear. If you have added/removed characters yourself or explicitly turned the master switch off, Nianyu will not overwrite your existing settings.",
            "**Add characters**: “Add placeholder character” in the panel adds an original geometric figure (a default character, not any commercial character); “Import character pack / Import folder” imports your own assets.",
            "**Supported formats**: static illustrations (png / jpg / webp / gif), 3D models (`.vrm` / `.glb` / `.gltf`), Live2D (Cubism 4's `.model3.json` and Cubism 2's `.model.json`). You can also **drag a zip character pack, model files, or a whole character folder straight into the window** — the entry file is detected and unpacked automatically.",
            "**VRM natural stance / gaze tracking / motion amplitude (v3.0.8)**: imported VRM models probe the skeleton's real arm angles on load and automatically settle from T-pose into a natural stance with arms about **15°** down (compatible with A-pose and VRM0), then layer idle motions like breathing, head shakes and arm swings; the eyes and head follow the mouse (the character window uses the global cursor; the character stage uses the main-window mouse). **Eye tracking is an independent feature**: even with motion amplitude set to **0%** and the body frozen in the natural stance, the gaze still follows as usual. Each character card has a **“Motion amplitude” slider** (0–100%, step 5%, default 100%) that only affects 3D idle motion, not blinking / lip-sync / expressions; in “Settings → Themes & appearance → Advanced settings → Motion groups → Desktop pet animation fine-tuning” there are two extra sub-switches, **“Idle motion” and “Gaze follows mouse”**, both governed by the “Desktop character animations” group and the three-level motion gate.",
            "**Live2D runtimes**: the copyright of Cubism Core (`live2dcubismcore.min.js`) and the Cubism 2 runtime (`live2d.min.js`) belongs to Live2D Inc. and they are not distributed with Nianyu. Obtain them from the official source yourself and place them in the “runtime directory” (both the panel and settings have an “Open directory” button). When missing, the character shows “Cubism Core missing” at its feet instead of a white screen.",
            "**Binding a chat & interactive lines (since v3.0.1-beta.9)**: pick a conversation in the card to bind it. **With no chat bound, the desktop pet generates no lines at all**: no proactive / idle / click / drag text bubbles — only the “silent” expressions, motions, blinking and wandering remain. **After a chat is bound**, the pet connects to the AI model and generates all kinds of playful short lines **based on that chat character's persona** (character card, world book, memories and current conversation atmosphere) instead of a few fixed sentences; generation reuses the app's existing “proactive message” pipeline, with a minimum interval and concurrency limits, so the model is not called frequently. **All these lines are visible in the conversation**: the model's original sentence is also written into the bound chat as a “character proactive message”, readable in both the main and mini window message lists (the pet's bubble only trims for display and never alters the original). If the model is unconfigured, the call fails, or you are offline, it **degrades silently**: no bubble, no error popup, and fixed copy is never passed off as model output. Pet lines are an **independent feature** under the explicit authorization of “bind a chat” and are **not affected by the “Proactive messages” master switch / per-chat switches in settings**: even with proactive messages off, a bound pet still generates lines at its throttled rhythm; to make it fully quiet, unbind the chat or turn off “Autonomous behavior / bubbles”. Click / drag are high-frequency instant feedback and **never trigger model requests** — they only give expression / motion / sound feedback. When bound, **left-clicking the character** still jumps to that conversation; **when unbound**, left-click only gives feedback and does not jump, and the right-click menu keeps working.",
            "**Right-click menu**: click-through lock, pin character, bind/return to chat, open character stage, manage characters, hide character. All menu colors follow theme variables and were verified for readability at WCAG AA across all 14 themes and frosted glass. “Bind/return to chat”, “Open character stage” and “Manage characters” take effect instantly on click: clicking the character stage **goes straight into that character's own stage preview** (rotatable, zoomable, readable aloud) instead of stopping at the character list page.",
            "**Menu still works after closing the main UI (fixed in v3.0.2)**: even if you have closed Nianyu's main interface (to tray, or by closing the window), “Bind/return to chat”, “Open character stage” and “Manage characters” in the right-click menu **still summon the main UI** and land in the right place — no more “clicked with no response”. Previously, navigation commands were dropped once the main UI was destroyed; now it is rebuilt automatically and the command is delivered, and **the first click works** (no need to click twice).",
            "**“Manage characters” and “Open character stage” each go to their own place (fixed in v3.0.2)**: “Manage characters” enters the **desktop character panel** (character list page), while “Open character stage” enters that character's own stage preview. Previously, if you were already inside some character's stage preview, clicking “Manage characters” **appeared to stay on the stage** because the stage had not been closed; now it correctly closes the stage and returns to the character list.",
            "**The right-click menu has open & close animations (added in v3.0.2)**: menu open and close are both **linear** animations (default 0.20s linear, adjustable in motion fine-tuning since v3.0.3); on close, the animation plays out before disappearing instead of vanishing with a snap. The animation is governed by “Themes & appearance → Motion” (with motion off, menus open/close instantly with no residue).",
            "**Pet bubble pop-in animation (adjusted in v3.0.2)**: the message bubble above the pet's head uses a **linear** pop-in animation (0.18s linear), governed by the motion toggle.",
            "**New messages in the bound chat pop up over the pet in real time (added in v3.0.2)**: once a chat is bound, whenever **a new message arrives** in that conversation (an AI reply or your own message), its content **pops up in real time in the bubble over the pet's head** (long text is truncated) — no need to wait for the pet to speak on its own. The pet's own spontaneous lines still pop up separately on their original rhythm, and the two never duplicate. System notices, failure messages and image-only messages do not pop bubbles.",
            "**Dragging can reach all four screen edges (fixed in v3.0.1)**: dragging the character to the very top or the left/right edge now makes the character body **hug the edge**, no longer blocked halfway by an invisible “air wall” (previously the whole transparent window was confined to the work area while the character sat at the bottom center, leaving the upper half unreachable and blank space on the left). Bounds are now judged by the character body itself; transparent parts may extend past the screen, and the character can be placed anywhere on the desktop. Releasing stops it instantly — no more “mouse released but still dragging, character chasing the cursor” (a watchdog also cleans up in extreme cases).",
            "**Hide character (right-click menu)**: removes **the current character** from the desktop and automatically unchecks its “Show” checkbox in the panel (the checkbox stays in sync with the desktop state). The character is not deleted — check “Show” again in the panel and it returns to the desktop immediately. Note that “Hide character” only affects the current character and **does not touch** the “Show on desktop” master switch, so other checked characters keep showing — one desktop supports multiple characters at once.",
            "**Click-through lock**: when locked, the character is fully click-transparent (it does not block windows underneath) and can only be unlocked from the panel or the right-click menu — ideal for parking a character in a screen corner long-term.",
            "**Pin character (since v3.0.1-beta.9)**: when pinned, the pet always sits **below the floating ball and above the mini / normal windows**. On macOS, Electron levels stack as “floating ball `screen-saver` > pet `pop-up-menu` > mini window `floating`”; **on Windows, Electron's level does not participate in Z-ordering** (all always-on-top windows share one topmost band, ordered by creation order / focus), so Nianyu additionally uses `moveTop()` to explicitly raise the three floating-ball windows to the top of that band, re-asserting immediately on key paths (creation / pin toggle / summon) with a low-frequency fallback about every 1 second (covering dynamic cases like “clicking the pet raises focus”), without stealing focus or affecting ball dragging or the single cursor. Previously, both being at the top band caused “the pet covering the floating ball”; now, toggling the pin, re-enabling the pet, summoning from tray, or rebuilding the floating ball all keep the layering correct. **Fixed in v3.0.1**: the moment the ball's panel expands or replays its animation, the layering is re-asserted, so the expansion animation stays above the pet throughout instead of “jumping above only after expanding”. Turning the pin off returns the pet to the normal window layer. **This Z-order fallback has not yet been visually inspected on real-machine GUIs; verification on an actual Windows machine is recommended.**",
            "**Character stage**: “Character stage” on the card opens a preview window with drag-to-rotate and wheel zoom; “Say a line” reads a line aloud with the current TTS configuration and drives lip-sync (3D uses the `aa` expression; Live2D uses `ParamMouthOpenY`).",
            "**Stage slider controls model size (added in v3.0.2, fixed in v3.0.4)**: the character stage gains a **“Model size” slider** — drag with the mouse to adjust the model size continuously (range 0.6–5.0 (widened from 2.0 to 500% in v3.0.10), step 0.05, fully aligned with the desktop wheel since v3.0.3), with the current percentage shown live on the right; it shares the same range and step as wheel zoom, and the two can be mixed freely. **Fixed in v3.0.4**: dragging this slider previously made the stage window vanish (the zoom broadcast triggered a snapshot refresh that wrongly ran the close-stage branch); now you can adjust freely and the window stays open.",
            "**Wheel zoom (added in v3.0.1-beta.2, fixed in v3.0.2)**: hover the mouse over the pet's **character body** and scroll up to enlarge, down to shrink (range 0.6–5.0 (widened from 2.0 to 500% in v3.0.10), step 0.05); the size is remembered and kept across restarts. Note that you must be “hovering over the character” for this to trigger — hovering the bubble or blank space does not zoom. **Fixed in v3.0.2**: the zoom value was saved, but **the picture did not visibly change** — the scale variable was written on the character's inner container while the actual scaling transform happened on the outer layer, which always read the default. The scale variable now lives on the layer that actually takes effect, so **wheel zoom is now visible to the eye**.",
            "**Window hugs the character body; enlarging no longer teleports (v3.0.12 architecture refactor, v3.0.14 root fix for jitter)**: the character is now **rendered 1:1 at its real size**, and the **right-click menu appears to the right of the right-click cursor, vertically centered on it** (flips automatically near screen edges and does not move with zoom), while the bubble shifts up with the character's height (no longer overlapping an enlarged character). **Since v3.0.14, the window takes the maximum size once at creation (about 1100×1332) and its size and position never change afterwards** — zoom only changes the character body's rendered size, with the foot point naturally pinned by `bottom:10px`, giving **zero window jumps, zero flicker, zero twitching** throughout scrolling; the old “change window per zoom step” behavior and v3.0.13's “two big jumps at the start and end of a gesture” have been completely removed. The menu position is determined from the cursor at the moment of the right click, **fixed to the right of the cursor and flipping automatically near edges**, so it neither drifts with zoom nor flies to the other side of the screen. **A save happens only 180ms after you stop moving**. Existing position and size settings need no migration.",
            {
              text: "**Adjustable proactive speech frequency (added in v3.0.3, enhanced in v3.0.5)**: the “Proactive speech” row in the character card offers three input methods — **slider + numeric input + time unit** — use any of them.",
              sub: [
                "**Units**: minutes / hours / days (no seconds unit). Minute mode 0–60 per minute, hour mode 0–3600 per hour, day mode 0–86400 per day. **Since v3.0.5 the unit is remembered per character** — set it to “days”, close and reopen the panel, or even restart the app, and it stays “days” instead of being reset to “minutes”.",
                "**Numeric input (added in v3.0.5)**: type an exact number directly in the box; it applies on blur or Enter. Clearing the box does **not** set the frequency to 0 (which would silently disable proactive speech) — it falls back to the previous value; out-of-range values are clamped to the current unit's maximum.",
                "**Two-way sync**: dragging the slider updates the box; typing a number moves the slider; switching units converts the value automatically (e.g. 2/min = 120/hour).",
                "0 = no proactive speech at all (not even a timer is created). The slider value **is the actual target rate**, never silently capped by some fixed interval. Above 20 per minute the value turns warning-colored with a model-call cost hint.",
                "If the value is below 1 per unit (e.g. 1/day but “minutes” selected), it clearly shows “**less than 1 per minute**” instead of the misleading “0 per minute”.",
              ],
            },
            "**Visible, fine-tunable menu animations (v3.0.3, fixed in v3.0.5)**: the default duration was raised from 0.14s to **0.20s** with a larger amplitude (`scale 0.96→1` + translation). **Fixed in v3.0.5 (third user report, confirmed at the render level)**: the root cause was the system's “Settings → Accessibility → Visual effects → Animation effects” off state hitting `prefers-reduced-motion` — v3.0.4 had lowered it to 0.01ms, visually equivalent to no animation. This release has **fully moved menus/bubbles out of that media query** (only the infinite-loop breathing/wandering animations stay disabled under it), so now even with the system's “reduce motion” on, the linear pop-in and linear retract are visible. Clicking a menu item **plays the retract animation before executing the action**. In “Settings → Themes & appearance → Advanced settings → Motion groups → Desktop pet animation fine-tuning” you can separately adjust menu duration, bubble duration, and the bubble dwell base (default 3s) / per extra 20 characters (default 1s) / cap (default 10s) — 5 sliders in total, shown only at the “Custom” level; with the “Desktop character animations” group off, this block is grayed out with an explanation.",
            "**Bubbles have a retract animation and duration by length (v3.0.3; visibility confirmed in v3.0.5)**: pet bubbles now animate **pop-in + dwell + shrink** (all linear). Dwell time is computed from the displayed text's length: 3 seconds at 20 characters or fewer, +1 second per extra 20 characters, capped at 10 seconds (all three parameters adjustable). New messages interrupt the old bubble and replay the animation; long text is truncated by code points, never splitting an emoji into mojibake.",
            "**Stage zoom syncs both ways and enlarging is no longer blurry (v3.0.3; single-channel rewrite in v3.0.12)**: dragging the “Model size” slider or wheel-zooming in the character stage **synchronously resizes the desktop character** (since v3.0.12 it syncs **once on release/commit** — the pet no longer follows in real time during the drag, a necessary cost of eliminating dual-channel flicker); conversely, wheel-zooming on the desktop updates the stage slider too. Stage enlargement is no longer blurry — rendering resamples at the final size (3D / Live2D render resolution rises with zoom), sharing the same sharp path as the desktop pet. The zoom range is unified at **0.6–5.0** (widened from 2.0 to 500% in v3.0.10). **Also fixed in v3.0.12**: after enlarging, the stage cropped the top/left and could not scroll — the scrolling container is now safely centered, 5× can scroll to the edges, and dragging no longer flickers. **Also fixed in v3.0.13**: after enlarging, rotating now scrolls fully to the head/feet, and the model never draws past the stage boundary.",
            "**Asset sources**: only import models you own the rights to or that are licensed for commercial use. Nianyu bundles no third-party characters, textures or audio; imported assets render locally and are never uploaded.",
          ],
        },
      ],
    },
    {
      id: 'guide-sidebar',
      title: 'Chat sidebar collapse',
      kw: ['sidebar', 'collapse', 'retract', 'restore', 'fullscreen chat'],
      body: [
        { type: 'p', text: "The « button at the head of the chat list collapses the conversation list so the chat area fills the page. Since v3.0.55 collapse and restore use a 0.28s linear animation controlled by the global animation master control (Panel group); with animations off they snap instantly." },
        {
          type: 'ul',
          items: [
            "After collapsing, a “›” restore button appears at the bottom of the left navigation icon column (below the settings icon).",
          ],
        },
      ],
    },
    {
      id: 'guide-launch',
      title: 'Launch on startup',
      kw: ['startup', 'auto start', 'launch', 'launch', 'boot'],
      body: [
        { type: 'p', text: "The “Launch on startup” toggle in “Settings → General” (on by default)." },
        {
          type: 'ul',
          items: [
            "Nianyu starts automatically after system login; turn it off to start manually.",
          ],
        },
      ],
    },
    {
      id: 'guide-stats',
      title: 'Statistics',
      kw: ['stats', 'token', 'consumption', 'stats', 'bond', 'pie chart', 'favorite', 'affinity', 'companionship', 'estimate', 'missing', 'archived', 'source', 'relationship stage', 'group diary'],
      body: [
        { type: 'p', text: "The left “📊 Stats” summarizes Token consumption and character statistics. The global / character / model / per-message views all derive from one Token ledger, so their figures always agree." },
        {
          type: 'ul',
          items: [
            "Character panel: bond + relationship category tags. The bond (0–1000, one level per 100 points) enters the chat prompt as a “long-term relationship stage”, listed alongside — and never overwriting — current affinity and mood; at bond 100, a full progress bar in the dialog promotes to Lv.2.",
            "**Group-chat diary context is bounded (v3.0.40)**: group chats inject at most 8 entries / 1,600 characters of diary comments and summaries per character's visible scope, at most 2 per entry, stably sorted recent-first by date; direct chats still recall on mention as needed, unaffected.",
            "Model usage ranking: sorted by cumulative tokens per model, **including all models and archived history** (after disabling or deleting a model, its history attribution remains, and internal calls count toward actual usage).",
            "**Source breakdown (v3.0.38)**: the stats page shows shares across real (api) / gateway total (gateway_total) / estimated / missing / legacy, plus two separate buckets: “Unattributed (internal calls, included in total tokens)” and “Archived (excluded from current stats)”.",
            "**Per-message source tag**: each message's tokens carry a source — real shown directly, estimated `~N (estimated)`, missing `—`, legacy `(legacy)`; consistent across the main and mini windows.",
            "**Deletion accounting**: deleting a chat moves its ledger into the archive while model usage history is kept (archived included), and total tokens plus character stats decrease; exported backups include Token records and stats restore on import.",
          ],
        },
        { type: 'h', text: 'Token pie chart & your favorite character' },
        {
          type: 'ul',
          items: [
            "**Token pie chart**: shows Token consumption share per character, merging anything below 10% into “Other”; click the chart for the full list; colors follow the theme. Entering the stats screen expands it once; it replays only when tokens truly change (i.e. you chatted).",
            "**Your favorite character**: the topmost, visually heaviest card in the stats screen; shows name, avatar, time together, gender, tokens and signature. The ✎ at its top-right opens the edit screen to set occupation / personality / hobbies / nationality / education / favorite dish (each ≤60 characters), gender (male / female / unset) and signature (multi-line ≤120 characters); only “Save” applies, and switching characters clears these fields. When unset, a big plus shows — click it to pick someone. The character picker shows 5 per screen; scroll with the mouse wheel or drag the scrollbar on the right for more.",
            "**Affinity / time-together ranking**: with equal affinity, longer time together wins; remaining ties break alphabetically. The main UI shows the top five; click through for all.",
          ],
        },
      ],
    },
    {
      id: 'guide-search',
      title: 'Settings search & second-level navigation',
      kw: ['search', 'find', 'settings', 'search', 'second-level page', 'back'],
      body: [
        { type: 'p', text: "The search box at the top of the settings page covers every setting item (including entries inside the model management second-level page)." },
        {
          type: 'ul',
          items: [
            "Candidates are sorted by relevance with match highlighting; clicking or pressing Enter switches to the matching second-level page, scrolls there and highlights the item.",
            "**Recent searches (fixed in v3.0.35)**: when focused with empty input, the last 5 history items show; clicking one puts its keyword into the search box, the candidate panel stays visible and Enter jumps — no more “pop out then snap back”. The root cause was history items' mousedown bubbling and triggering the just-mounted panel's outside-click close; bubbling is now blocked, and the original 150 ms cancellable blur delay is kept as a defense.",
            "The back button of the font / character card / model management second-level pages is fixed to the right of the page name; clicking the “Settings” icon on the left again returns straight to the settings home.",
          ],
        },
      ],
    },
    {
      id: 'guide-model-compat',
      title: 'Desktop character model compatibility (VRM / GLB / Live2D)',
      kw: ['vrm', 'glb', 'gltf', 'model', '3d', 'live2d', 'cubism', 'illustration', 'svg', 'archive', 'zip', 'chinese file name', 'japanese', 'blurry', 'not moving', 'blinking', 'breathing'],
      body: [
        { type: 'p', text: "Since v3.0.6, desktop characters have systematically improved compatibility with common model packages." },
        {
          type: 'ul',
          items: [
            "**VRM now moves**: imported VRM characters show **obvious breathing (chest rise on inhale), head turning and nodding, natural arm swings, slight weight shifts, and natural blinking** on the desktop (enhanced in v3.0.7: v3.0.6's amplitude was so small only blinking survived) — no model-bundled animation needed, and not a fixed texture. Expressions and lip-sync match the model's actual expression names, including non-standard names like “Blink / Joy / Angry” from old VRM0.",
            "**No more blur on the desktop (v3.0.6; 1:1 rendering since v3.0.12)**: old versions rendered at ≥1.5× supersampling; since v3.0.12 the character is drawn into a 1:1 layout box and the window is physically larger, with the render-scale factor constant at 1 (pr=dpr, i.e. screen 1:1) and no per-level framebuffer reallocation — sharp and flicker-free.",
            "**Formats & encodings**: supports VRM 0.x/1.0, GLB/GLTF, Live2D Cubism 4/2, and PNG/JPG/WebP/GIF/APNG/AVIF/SVG illustrations; Chinese (GBK) and Japanese (Shift_JIS/CP932) file names inside zips are recognized correctly without texture loss. Dragging in a single `.model3.json`, `.model.json` or image file also imports correctly. Multi-animation GLBs auto-select the idle/loop segment; **since v3.0.34 an optional `idleClip`** can specify the idle animation exactly, with the original fallback still applying when the clip is not found.",
            "**Capability labels & compatibility enhancements (v3.0.34 / v3.0.36)**: the character panel labels by entry extension — GIF / APNG “loops, no pause or frame control”, SVG “scripts disabled, mostly static”. Since v3.0.36: frame sequences, FBX / OBJ / DAE / USDZ, GLB multi-animation state machines, Live2D proactive motion, VRM bundled clips, and an off-by-default authorization-gated script sandbox (see section 65 for details).",
            "**Still unsupported**: FBX / OBJ / DAE / BLEND / USDZ (clearly flagged, no crash or white screen); Live2D requires your own Cubism Core/runtime; per-package cap 800 MB, at most 8 directory levels scanned.",
          ],
        },
      ],
    },
    {
      id: 'guide-about',
      title: 'About Nianyu (brand tagline / version / GitHub)',
      kw: ['about', 'nianyu', 'version', 'author', 'qianfang', 'github', 'tagline', 'everything can be talked about', 'feelings find their echo'],
      body: [
        { type: 'p', text: "Open from “Help → About Nianyu” or the bottom of the settings page. After the v3.0.4 redesign, the copy keeps only **“Everything can be talked about; feelings find their echo”** — the old long self-introduction is gone; **v3.0.5** removed the frame and background around the tagline and dropped the trailing period." },
        {
          type: 'ul',
          items: [
            "The page's key visual is the brand logo + breathing accent line + tagline card, with the author **Qianfang** and the current **version badge** below.",
            "A **GitHub button** opens the project page https://github.com/qufang888/Nianyu-Chat directly (a failed external link degrades silently without affecting the dialog itself).",
            "All colors use theme variables and stay readable across all 14 themes; the accent-line animation obeys the in-app motion toggle and degrades to static when the system “reduce motion” setting is on.",
            "**Fixed in v3.0.5**: the About dialog is a full-screen overlay; while it was open, using the desktop pet's right-click menu for “Bind chat / Open character stage / Manage characters” did nothing (the overlay blocked the UI); now these three actions close the About dialog automatically and navigate normally.",
          ],
        },
      ],
    },
    {
      id: 'guide-update',
      title: 'Software updates (auto check / download installer)',
      kw: ['update', 'upgrade', 'version', 'check update', 'auto update', 'download update', 'github', 'update', 'upgrade', 'version', 'release'],
      body: [
        { type: 'p', text: "Nianyu checks for new versions automatically and can download installers straight from GitHub." },
        {
          type: 'ul',
          items: [
            "Auto check: once ~8 s after startup (can be disabled in settings), then every 6 hours; it only reads the version number from GitHub and never uploads local data.",
            "Notice: on a new version, a banner appears at the top of the chat UI (version number + download / open release page / × ignore this version); × ignores only that version — newer ones still notify. Since v2.3.48, an update dialog also pops in the main UI (once per version; manual checks do not pop it), and reminders can be disabled permanently in settings (both the dialog and the banner disappear; manual checks unaffected).",
            "Download: the installer streams into the system “Downloads” folder (written as a .part temp file first, then renamed), showing percentage and received size; enabling “Auto-download when an update is found” starts the download automatically.",
            "Install: after download, use “Show in folder” or “Install now and quit” (launches the system installer and quits Nianyu to avoid file locks).",
            "Settings path: Settings → General → “Software update”; includes the current version, check for updates, download/install entries, plus “Check for updates on startup” (on by default), “Auto-download when an update is found” (off by default) and “Disable update reminders” (off by default).",
          ],
        },
      ],
    },
    {
      id: 'guide-backup',
      title: 'Data backup & restore',
      kw: ['backup', 'restore', 'data', 'backup', 'reset', 'path', 'log'],
      body: [
        { type: 'p', text: "Nianyu keeps data on your machine; you can back it up and restore it manually." },
        {
          type: 'ul',
          items: [
            '**New backup system in v3.0.67**: at the top of Settings → Backup & restore, "New backup format" offers two choices — (1) **Portable backup (default, recommended)**: encrypted with the built-in key (a unique key derived from a random salt per archive); create it on PC A, copy it to PC B and drop it into Nianyu (or click "Import backup" in the first-run wizard / settings) and confirm once to restore — **no passphrase or key file needed**; (2) **Secure backup (passphrase)**: generates a one-time 24-character passphrase shown only once; restoring on another PC requires it. Both are full AES-256-GCM ciphertexts that ordinary tools cannot open. The boundary of a portable backup is that anyone who has a copy of Nianyu and the file can restore it; choose secure backup if you need protection against that. Both the settings page and first-run wizard provide "Convert to portable" and "Convert to secure" buttons — legacy plaintext ZIP, secure v2 and portable v3 **convert freely** into each other (saved as a new file, source untouched; legacy ZIP still restores directly; v2→v3 asks for the source passphrase, v3→v2 shows a fresh passphrase).',
            "Create/restore backups or export archives in the “Backup” settings; a custom data directory and default backup directory are supported.",
            "Since v3.0.19, backups are portable v2 archives: the app generates a 24-character one-time passphrase, shown once in a custom dialog where it can be copied; after closing, it cannot be viewed again and a forgotten passphrase cannot be recovered. The passphrase-derived key wraps only the master key; nianyu-master.key is never stored raw inside the archive — migrating machines needs only the passphrase.",
            "A v2 backup is a full-state snapshot: the entire data directory (characters, sessions and chat history, message images/videos, memories, Moments, diary entries and comment summaries, story nodes, all settings and model Keys) + userData/skills.json and the skills directory + proactive-nhpp.json + custom-sounds/ + character-runtime/; inside the archive it is partitioned into data/ and userdata/.",
            "Machine-local configuration — path-config.json, custom-data-path.txt, nianyu-master.key, tts-cache and .nyenc.tmp — is not packaged and not overwritten; the new machine keeps its own after migration.",
            "Restore entry points: pick a file on the settings page, or drag a .NY straight into the main window / companion mini window (other file types still go through the existing quick import). v2 first reads the version without the passphrase, asks for a custom confirmation if it is too new, then takes the one-time passphrase for a full restore and restart; a wrong passphrase / tampered archive errors in place with zero data changes and no restart.",
            "v1 .NY (v3.0.18 and earlier) restores on the same machine via the legacy local-key method; across devices you must still copy nianyu-master.key; legacy plaintext zips restore directly, converter outputs remain v1 and also need the key across machines. Only v2 promises full consistency.",
            "Backup file names include the creating app version: NianyuBackup_v3.0.19_20261125_163045_123ab9c.ny; legacy plaintext .zip files can also be converted via “Convert legacy ZIP backup” into _converted.ny in the same directory — the original ZIP is untouched.",
            "Restoring a backup made by a newer app version first warns “may be incompatible” and suggests upgrading; restoring proceeds only after confirmation (old backups without a version manifest do not warn).",
            "“Reset settings” clears configuration only; “Delete all data” wipes all local data — use with care.",
            "Error logs can be viewed and exported in settings; model error overlays explain the cause and remedy in your language.",
            "**Per-type data export (new in v3.0.1-beta.2)**: character cards / world books / rules / memories / chat history can each be exported separately from their own screens as SillyTavern-compatible JSON — the character editor, world book editor, rule editor (single entry) and the Library “Rules” page (all), the memory panel, and the chat window's “⋯” menu each have an entry, making it easy to move data to third-party software or local archives.",
          ],
        },
      ],
    },
    {
      id: 'guide-stories',
      title: 'Story node sidebar (first-frame position / icon-anchored popup)',
      kw: ['story node', 'storyline', 'sidebar', 'divider', 'first frame', 'teleport', 'popup', 'icon anchor', 'position memory', 'stories', 'drag', 'motion'],
      body: [
        { type: 'p', text: "With “Storyline” enabled via the chat's “Other actions”, a “story nodes” icon appears on the **left** of the chat; right-click any message to “Mark as story node”, and hovering the icon expands the sidebar listing all nodes (click to jump to the corresponding message)." },
        {
          type: 'ul',
          items: [
            "**First frame already below the divider (v3.0.1-beta.11)**: on cold start, opening the app, switching chats, or opening the mini window, the icon's **first frame is fixed below the divider** (between the chat bar and the proactive-message/bond mini window + TTS bar above); it never appears straddling the divider, nor teleports downward on hover or click. Previously the sidebar rendered conditionally on async results and the first frame was not clamped, so the icon drew on the divider and jumped to the correct spot after interaction.",
            "**Pops out from the icon (v3.0.1-beta.11)**: the panel matches the request-queue panel's style, **anchored at the story-node icon** with a slight scale + fade-in (`transform-origin` pinned to the icon side, `scale(0.92) → 1` + `opacity 0 → 1`), no longer sliding in with a large displacement from behind. The scale axis is on the icon side; collapsing folds toward the icon with a fade-out and **still never sticks midway over the icon**; the scale is subtle, not “tiny first, then huge”.",
            "**Position memory**: the vertical position adjusted by dragging the toggle is still remembered (`storiesDockTop`) and is not reset by switching/opening chats; **the remembered position participates in first-frame placement** (main and mini windows both read it synchronously from settings), eliminating the post-render async backfill jump on normal startup; only in the extreme case where settings load later than the sidebar is ready does a single correction happen before paint between two legal positions (both below the divider), with the final position always correct — never back to mid-divider; vertical bounds are computed dynamically from UI landmarks: the top stops below the “proactive messages/bond” row baseline, the bottom above the icon row over the input box.",
            "**Hover intent**: if you hover to expand but never move into the panel, it auto-retracts after 1.5 s; once the pointer enters the panel it stays open, and leaving the sidebar retracts it immediately; it never auto-retracts while dragging or renaming.",
            "**Motion toggle**: the expand/collapse animation is governed by the three-level master switch in “Themes & appearance → Motion”, under the advanced animation settings' **“① Panel expand/collapse” group** with an independent toggle; the “motion speed” multiplier applies too (durations × multiplier). Main and mini windows behave identically.",
          ],
        },
      ],
    },
    {
      id: 'guide-queue',
      title: 'Request queue (QPS queue visualization)',
      kw: ['queue', 'queuing', 'qps', 'rate limit', 'queue', 'docked', 'reorder', 'countdown'],
      body: [
        { type: 'p', text: "A docked queue icon on the right edge of the main window shows each model's QPS request queue in real time (v2.3.46)." },
        {
          type: 'ul',
          items: [
            "Docked icon: docks to the main window's right edge by default, draggable **only up and down along that edge** (position remembered); shows 🕒 and a total-queued badge, semi-transparent when the queue is empty.",
            "Click the icon to open the full queue panel (**linear animation**); click the icon again or × to collapse; **the panel auto-retracts 1.5 s after the mouse leaves** (moving back cancels immediately), with transition animations both ways.",
            "Each model's queue is **shown in separate tabs**, independent and separately timed.",
            "Manual reordering: **drag entries** or use ↑↓ to change the send order; the main process releases them in the new order; while the head is counting down it shows “counting down” and is locked against moves.",
            "The mini window and floating ball do not offer this panel, but their requests queue equally.",
          ],
        },
      ],
    },
    {
      id: 'guide-diary',
      title: 'Diary (current identity & AI visibility)',
      kw: ['diary', 'current identity', 'visible', 'comment', 'summary', 'search', 'tag', 'history', 'diary', 'journal', 'privacy', 'search'],
      body: [
        {
          type: 'ul',
          items: [
            "The 📔 Diary entry in the sidebar opens the diary page. The top shows “Current identity (name)”, defaulting to the identity in use under “Settings → My character card”; you can also use the “Diary identity” dropdown beside it to switch temporarily to any self-identity on this page (v3.0.23). The switch is valid only within this diary-page session — restarting or leaving and returning goes back to the “current identity”, and settings are unchanged. Switching clears unsaved drafts to avoid writing under the wrong identity. Old diaries (including those left by deleted identities) are automatically attributed to the current identity, with body, AI comments and summaries all preserved.",
            "With no self-identity, it prompts “Please create an identity before writing a diary”; “Create identity in Settings” jumps to the identity section in settings with a highlight. The diary page uses an opaque theme color as its background, and when maximized the editor and body box fill the main area with the window (v3.0.23); its colors share the same “input-box appearance” settings as the chat input.",
            "New diaries default to “Allow AI comments” off and no visible characters: the body is stored only on this machine — never uploaded, never entering AI context, summaries or memories. It is just an ordinary diary.",
            "“Allow AI comments” and “Visible characters” are in series: with the master toggle off, the checkbox area is entirely grayed out and shows “🔒 Local only · hidden from AI”, and checking anything has no effect.",
            "With the master toggle on, you can check visible AI characters per entry (select all / clear supported). On save with a non-empty list, one comment is generated for each listed character; “Regenerate AI comments” regenerates manually. Comments fit that character's persona, current mood and affinity: high affinity and positive mood give warm empathy; low affinity or negative mood may yield no comment or a barbed one — both are legitimate outcomes.",
            "“AI auto-summarize diary” in settings defaults to off; you can click “Summarize this entry” manually on the diary page. Summaries are stored per character in a collection separate from chat memories.",
            "Later conversations inject only comments / summary artifacts that exist and are still visible; the diary body never enters the prompt, and characters outside the list answer “I don't know” for that entry. Removing a character, turning the toggle off, or editing the body invalidates the corresponding artifacts immediately; re-checking does not restore them — regenerate manually. Historical chat messages are not rewritten, but later turns no longer cite them.",
            "(v3.0.24) The visible-character list is now an independently scrolling 240px area, with select all / clear fixed at the top and long names hoverable for the full text; no matter how many characters, the diary editor never breaks.",
            "(v3.0.24) Comment timing is configured per character under “Settings → Diary & privacy → Comment timing”: random within a chosen window, minutes after saving, or a fixed daily time; NHPP mode uses a separate diary state file and does not affect chat proactive messages. Characters without a configuration still comment immediately after saving.",
            "(v3.0.24) You can reply directly under a comment and go back and forth multiple rounds: the AI adds just one round responding to your new reply, never firing automatically; on generation failure, click the notice to retry. “Regenerate AI comments” asks for confirmation first, revoking the old comments and the whole thread together.",
            "(v3.0.24) In Silent mode, comments and replies are still generated and saved — just without popups or sound; enabling the proactive-message do-not-disturb only affects the NHPP rhythm, which is a different thing from silence.",
            "(v3.0.25) Summaries and comments never overwrite each other: re-summarizing replaces only that character's old summary, leaving comments and the whole reply thread intact; re-commenting replaces only that comment thread, leaving the summary intact.",
            "(v3.0.25) After sending a reply, the input box clears immediately — no need to wait for the AI to finish; on failure, the original text returns to the box with a retry prompt. The edit panel scrolls internally in the mini window, so Save / Cancel always stay reachable.",
            "(v3.0.25) When ordinary chat mentions a diary entry (saying its title, or “this / that diary entry”, “in the diary…”), the AI recalls primarily from that entry's summary, falling back to comments and replies when the summary is missing; the diary body never enters the conversation.",
            "(v3.0.26) In dark themes, the search bar, results, hit highlighting and flashing bubbles all meet clear legibility standards; only one spot flashes at a time, and jumping to a message flashes the bubble itself rather than the whole row.",
            "(v3.0.26) After switching the chat identity, characters address you by the new identity in their very next reply; history is not rewritten. The new “bubble flash reminder” effect can be turned off separately in advanced settings.",
            "(v3.0.26) When chat mentions a diary (its title, “this / the entry just now”, “the diary says…” etc.), the AI reads the summary or visible comments as needed; without a mention, nothing diary-related loads and no extra tokens are consumed.",
            "(v3.0.27) Summaries output only the diary's key points, with no persona or “for easier answering” boilerplate; the body box and “Allow AI comments” never overlap at any zoom level, with at least 8px spacing.",
            "(v3.0.27) Both direct and group chats support on-demand recall: when a diary is explicitly mentioned, summaries are injected only for currently visible members; changing title / date / visible characters does not invalidate them, while editing the body does; still invisible across identities.",
            "(v3.0.25) “AI auto-summarize diary” defaults to on: saving a diary auto-generates its summary, and unchanged diaries are not re-summarized; it can be turned off in settings. Unchecking a character only affects future replies — existing comments / replies / summaries freeze at their last state and remain citable in chat.",
            "(v3.0.25) Regenerating comments / replies replaces the old thread instead of stacking. Under each diary card, each character's comment mode, next expected time and live countdown are shown, with clear states for sent / awaiting reply / NHPP dynamic evaluation.",
            "(v3.0.30) Diary search is fully upgraded: the search box switches between “All / title only / body only / tags only”; the “Advanced search” panel starts collapsed and expands to set multi-word AND/OR, excluded words, date ranges with quick times, tag filters and sorting. Input is debounced at 280 ms, conditions show as chips that can be cleared individually or all at once. The search box also supports space-separated words, exact phrases in double quotes and -excluded words, so the same things are achievable without memorizing syntax.",
            "(v3.0.30) Results are cards showing date, title, hit-location badge, relevance, highlighted hit snippets and context; body hits center on the match instead of the beginning, and clicking a card opens the edit view and tries to scroll to the hit paragraph, preserving search conditions and scroll position when returning to the list. 20 entries per page, with more loadable.",
            "(v3.0.30) The editor adds tag input: Enter or comma to add, up to 10 tags of 24 characters each; old diaries without tags are unaffected. Search history stores only the last 20 keywords locally (individually removable / clearable), never the body or results, never uploaded. Shortcuts: Ctrl/Cmd+Shift+F focuses the search box, Ctrl/Cmd+Shift+X clears all conditions, Escape closes history first and then the advanced panel.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3029',
      title: 'v3.0.29 fixes & polish',
      kw: ['connection check', 'probe', 'capability detection', 'false success', 'error notice', 'help', 'toolbar', 'hover', 'toggle', 'notification card', 'shadow', 'theme', 'v3.0.29', 'probe', 'tooltip', 'notify'],
      body: [
        {
          type: 'ul',
          items: [
            "**Connection checks and capability probes no longer false-succeed**: “Test connection” first inspects the provider's structured error (401 / 403 / 429 / 5xx / network trouble) and shows the error code, status and details on failure; empty replies or placeholder text like “sorry / error” no longer count as success. When a capability probe gets an empty 2xx it marks “undetermined”, and marks “unsupported” when the body carries an error — unusable features are never shown as available.",
            "**Unknown errors now offer help**: the error diagnosis' “Other errors” and fallback advice append one line below the existing steps — copy the error details and ask an AI assistant (e.g. ChatGPT, DeepSeek) how to fix it (the English UI carries the corresponding hint).",
            "**Toolbar hovers show toggle states**: hovering the “Scene illustration” and “Web search” buttons in the main window and mini window shows “Scene illustration: on/off” and “Web search: on/off”; while searching or after a failed search, the status still takes precedence.",
            "**Notification cards lose shadows, adapted to all themes**: background message cards removed all outer shadows and inner highlights in favor of layered strokes and fills; every theme has its own palette (aura gradients included), with text/background contrast at WCAG AA ≥4.5:1.",
            "**Notification close-button tooltip (fixed in v3.0.60)**: a separate 260x64 tooltip sits right-aligned in the transparent area above the card, never covering card content; it retracts linearly after 3s / 7s / 10s by text length, governed by the three-mode animation master control and the toast group switch.",
          ],
        },
      ],
    },
    {
      id: 'guide-encryption',
      title: 'Local encryption & backup security boundary',
      kw: ['encryption', 'backup', 'key', 'security', 'encrypt', 'backup', 'key'],
      body: [
        {
          type: 'ul',
          items: [
            "Local structured text (store.json, settings.json, diary.json, errors.json, matches/*.json, skills.json, proactive-nhpp.json) and binary media (chat images, character/self-identity avatars, Moments images, generated images/videos, character assets) are uniformly protected with AES-256-GCM transparent encryption; the key is generated automatically on this machine and saved at userData/nianyu-master.key. Opening these files in a text editor or image viewer reveals neither plaintext nor a viewable image.",
            "Upgrading to 3.0.18 encrypts existing plaintext atomically on first launch; on failure the original is kept and startup is not blocked; repeated launches do not re-encrypt.",
            "Backups are Nianyu's own binary container (magic NYENC001 + IV + AuthTag + ciphertext) with the on-disk extension .ny (shown as .NY in the UI); the first byte is N, not PK, so generic unzip tools cannot open it; one-click backup/restore in the app and direct restore of legacy plaintext zips both work, and the version preview reads both old and new formats.",
            "Settings → Backup & restore provides a “legacy backup format converter”: pick a legacy plaintext .zip backup to generate _converted.ny in the same directory — the original ZIP is untouched; the converted .ny can be restored and previewed directly.",
            "Security boundary: local data and backups use AES-256-GCM transparent encryption; the key is generated automatically on this machine and kept in the user data directory — no user action required. Encryption guards against plaintext reading, not against an attacker who already controls the whole machine. Since v3.0.19, v2 backups wrap the master key with a one-time passphrase; cross-device restore needs only the passphrase, no separate key copy; v1 and converter outputs still require copying userData/nianyu-master.key across devices. Keep your passphrase / key and backups safe.",
            "Explicit unencrypted exceptions (all re-generatable on demand or privacy-free): dataDir/tts-cache/*.mp3|*.wav (TTS-derived audio cache), userData/custom-sounds/* (user-supplied alert sounds), userData/character-runtime/* (Live2D/VRM runtime scripts); path-config.json / custom-data-path.txt contain only path configuration. Everything else local is encrypted.",
          ],
        },
      ],
    },
    {
      id: 'guide-feature-v3030',
      title: 'Skill resources, plugin tools & chat time',
      kw: ['skill', 'resource', 'plugin', 'tool', 'time', 'love strategist', 'knowledge base', 'workflow', 'skill', 'plugin', 'tool', 'chat time', 'goutou'],
      body: [
        { type: 'p', text: "Skills remain prompt-only injection with no script execution; imported plain-text resources are injected alongside the conversation as a few selected snippets, with load-failure reasons visible. Invocation states are discovery, selection, execution/injection, result and error." },
        {
          type: 'ul',
          items: [
            "Models that support tool calling can use both MCP tools and the controlled HTTP tools of enabled plugins; plugin tools must hit the URL whitelist and pass parameter validation, and the plugin JS entry is never executed.",
            "Settings → Chat time display offers 1 / 5 / 10 / 30 / 60 minute grouping thresholds: a timestamp shows only when the gap to the previous message reaches the threshold, regardless of sender. Timestamps stay right below the avatar in 24-hour format; day crossings show a date divider. Changes apply to historical messages immediately.",
            "Settings → Plugins → the full “Love Strategist” plugin provides a dedicated knowledge base (txt / md / json import, segmentation, tags, on-demand retrieval, source tracking, scope isolation), four real tools, multi-step workflows, model selection and execution records. The original built-in skill remains; profile writing requires explicit consent, and crisis scenarios prioritize safe referral.",
            "The knowledge base and profiles are stored in separate encrypted files, goutou-knowledge.json and goutou-profiles.json; import, delete or rebuild the index anytime on the settings page.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3031',
      title: 'v3.0.31 updater, themes, fonts, backup & window dragging',
      kw: ['updater', 'verification', 'sha256', 'theme', 'misty galaxy', 'font', 'import', 'backup', 'convert', 'zip', 'drag', 'maximize', 'search history', 'settings', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "The updater fixed .sha256 fetch misreporting: connection timeouts, read idles, HTTP statuses, missing checksum files and hash mismatches are distinguished; only recoverable network errors retry with bounded backoff. Missing or mismatched checksums never install, and SHA-256 verification has never been disabled.",
            "Theme switching is now a 0.3-second single-layer synchronized gradient, still governed by the three-level animation switch; the default theme on first initialization is “Misty Galaxy”, and existing theme preferences are not overwritten.",
            "Settings → Font style switches fonts; after importing TTF / OTF / WOFF / WOFF2 / TTC files you get the notice “Font added successfully. Go to settings and update the font setting to finish.”. Importing alone does not change the current font — you must select the new font in settings for it to take effect; each font ≤20 MB, at most 30 fonts.",
            "Settings search remembers the last 5, at most 20 history items; candidates show 5 by default, with “Expand all candidates (N more)” beyond, capped at 70vh when expanded.",
            "Backup & restore: new .ny backups import directly; legacy ZIPs import compatibly (truly parsed, converted and restored), or can first be “converted to a new backup”, producing an independent file and one-time passphrase. The original ZIP is never modified; the report explicitly lists data the legacy format never captured and could not migrate (skills, proactive-message schedules, custom sounds, character runtimes, machine-local path configuration) — this is not parsing loss. The passphrase shows once; keep it safe.",
            "Dragging a maximized window by its title bar auto-restores it to a normal window and follows the cursor continuously; a 3px threshold avoids conflict with single/double click, and double-click is suppressed for 300ms after restore. Normal dragging, window buttons and double-click maximize/restore are unchanged; on multi-monitor and mixed DPI, positioning clamps to the monitor work area without manual scaling.",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3032',
      title: 'v3.0.32 single-cursor & theme text gradient fixes',
      kw: ['dynamic cursor', 'double cursor', 'floating ball', 'native cursor', 'single cursor', 'theme text', 'gradient', '0.3s', 'initial setup', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "Fixed two cursors appearing while moving with the dynamic cursor on: the fade-in phase no longer mistakenly releases native-cursor suppression; after the pointer enters the window, a single cursor holds stably; after stopping, the “two first, then one” jump is gone.",
            "Fixed the native cursor flickering on the floating ball while the dynamic cursor persisted: the ball window's ownership-level restore branch now re-establishes gating and native suppression, so hovering and leaving both keep exactly one cursor at any moment.",
            "Switching themes or the dynamic-cursor toggle needs no extra action; you no longer have to nudge the pet to “reset” the cursor. Cursor position strictly follows event coordinates — no lerp / easing chase.",
            "Theme-switch text on the initial setup page and settings page now completes the same 0.3-second single-layer gradient in step with the theme cards, with no simplification of the animation; still governed by the three-level animation switch, and with animations off the text follows immediately.",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3033',
      title: 'v3.0.33 theme text, back to bottom, initial setup & liquid aura fixes',
      kw: ['theme text', 'gradient', 'back to bottom', 'initial setup', 'model', 'liquid aura', 'transparency', 'contrast', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "All theme text now transitions via a unified 0.3-second gradient from the root node: settings page, initial setup wizard, main UI, dialogs, mini window and floating ball text and controls all switch in step — no more “half a beat late” or mixed instant changes; the animation is not simplified and remains governed by the three-level animation switch.",
            "The back-to-bottom button hides immediately when clicked during its entrance blur, removing the translucent ghost stuck at the input box's upper edge; when fully shown it no longer looks hazy.",
            "Initial setup page: with a usable model already configured, you can close directly; without one, it still prompts and returns to the model step. Esc and the close button behave identically, and clicking the mask still never closes it by accident.",
            "The Liquid Aura theme now uses an opaque dark carrying surface, keeping text readable in the chat list, settings page, mini window, dialogs and floating-ball panel; the theme name is labeled “(bug pending fix)”.",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3034',
      title: 'v3.0.34 default sounds, search fixes, theme adaptation & pet compatibility',
      kw: ['lingyin', 'lingyin', 'alert sound', 'default theme', 'beta', 'dynamic cursor', 'recent search', 'candidate retract', 'right-click menu', 'frosted glass', 'wcag', 'error sound', 'gif', 'apng', 'svg', 'idleclip', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "**Default sound theme “Lingyin”**: the bundled local sound theme is renamed “Lingyin”, set as the factory default and enabled by default; existing user settings are not overwritten. “Lingyin” covers only the error / click / message-alert classes; dialog sound / mini-window popup sound / message-sent sound still use the Classic defaults.",
            "**Dynamic cursor title tag (Beta)**: the “Dynamic Canvas cursor” setting gains a “ (Beta)” suffix uniformly across ten languages; the suffix is not translated and the feature itself is unchanged.",
            "**Settings search fix**: after clicking a “recent searches” item, the candidate panel stays visible instead of “popping out then snapping back” — the 150ms delayed close after blur can now be cancelled by refocusing or by clicking a history item.",
            "**Pet theme adaptation**: across all 14 themes, the right-click menu, bubbles and name follow theme colors; the frosted-glass state blends the theme panel color at 92% to guarantee opacity, text contrast reaches WCAG AA, and the aura accent chain is preserved.",
            "**Error sound completed**: the model error overlay now also plays the error sound, consistent with the global error dialog and error boundary; confirmation dialogs no longer play the dialog sound (removed in v3.0.40).",
            "**Pet compatibility enhancements**: GIF / APNG labeled “loops, no pause / frame control”, SVG labeled “scripts disabled, mostly static”; GLB supports an optional `idleClip` to specify the idle animation exactly. Since v3.0.36: frame sequences, FBX / OBJ / DAE / USDZ, multi-animation state machines with cross-fades, Live2D proactive motion, VRM bundled clips, and a third-party script sandbox that is off by default with per-character authorization; `.blend` etc. remain unsupported with clear notices.",
            "**Dragging infrastructure untouched this round**: the three drag systems, shared underlying facilities, window layering and cursor arbitration stay as they were.",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3035',
      title: 'v3.0.35 search & floating-ball menu fixes, dual-cursor hardening, Lingyin sounds completed',
      kw: ['recent search', 'enter', 'candidate retract', 'floating ball', 'right-click menu', 'docked', 'double cursor', 'legacy backup', 'lingyin', 'alert sound', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "**Recent searches stable**: after clicking a history word, the candidate panel no longer snaps back instantly, and Enter jumps; the root cause was history items' mousedown bubbling and triggering the just-mounted panel's outside-click close.",
            "**Floating-ball right-click menu never covers the ball**: the menu avoids both the ball window and the panel window; when docked to an edge it prefers the ball's opposite side, and if every candidate overlaps, it takes the one overlapping the ball least.",
            "**Double cursor possible after importing a legacy backup**: renderer-side gating initialization is hardened, bringing this window's drawable glyphs into the native-suppression condition; the shared single-cursor arbitration facilities are unchanged. Pending on-device GUI verification.",
            "**Lingyin covers all sounds**: the message-sent / dialog alert / mini-window popup user-supplied sounds are completed, now covering all 6 classes (8 mp3 files).",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3036',
      title: 'v3.0.36 drag responsiveness, floating-ball dual-cursor fix & pet compatibility enhancements',
      kw: ['drag delay', 'spring', 'critical damping', 'floating ball', 'double cursor', 'danger color', 'contrast', 'pet', 'frame sequence', 'sprite sheet', 'fbx', 'obj', 'dae', 'usdz', 'glb', 'state machine', 'cross fade', 'live2d', 'motion', 'vrm', 'clip', 'script sandbox', 'pet.js', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "**Floating-ball hover dual-cursor fix**: only the ball window side pairs GATE release with the interactive state; the main / mini windows, pet and shared cursor arbitration are zero-change.",
            "**Drag responsiveness & lurking issues**: the pet spring is now critically damped (K=1800 / C=80); the title bar gained a mouseup-loss fallback; mini-window edge snapping merged into drag writes.",
            "**Danger-color AA**: a new text-only `--color-danger-ink` keeps dangerous text at ≥4.5:1 across all 14 themes.",
            "**Pet compatibility enhancements**: frame sequences / sprite sheets; FBX / OBJ / DAE / USDZ; GLB multi-animation state machine + cross-fades; Live2D proactive motion; VRM bundled clips; `pet.js` does not run by default — after per-character authorization it executes in an isolated sandbox, whitelist messages drive expressions / bubbles, and outbound connections and app-API access are forbidden.",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3037',
      title: 'v3.0.37 verification gate wrap-up fix',
      kw: ['verification gate', 'floating ball', 'double cursor', 'false red', 'clean workspace', 'qianfang'],
      body: [
        {
          type: 'ul',
          items: [
            "**Verification gate fix**: the floating-ball dual-cursor verification script now checks the fix's existence and non-ball-window region consistency, so a clean workspace no longer falsely fails after release; product code is zero-change.",
            "Signed this release: Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3070',
      title: 'v3.0.70 Steadier dragging, overlay retract animations, and auto-retry on network hiccups',
      kw: ['drag', 'teleport', 'stutter', 'pointer capture', 'find messages', 'random event', 'tutorial', 'quick import', 'retract animation', 'network', 'retry', 'ECONNRESET'],
      body: [
        {
          type: 'ul',
          items: [
            '**Steadier dragging (no more teleporting on fast drags)**: dragging the main/mini window title bar now uses system-level pointer capture. During fast drags the event stream no longer breaks when the cursor briefly leaves the window bounds, so the window follows the cursor the whole way without freezing and jumping; the dragging feel (1:1 tracking, zero batching latency) and double-click maximize/restore behavior are unchanged.',
            '**Retract animations added to overlays (message search, random-event dialogs, etc.)**: the main-window Find Messages panel, the random event dialog, the tutorial, the quick-import overlay for dragged-in files, and the backup/restore drop hint all play a ~160 ms linear retract animation before disappearing, matching their pop-in; all are governed by the animation master switch (three modes) and the animation speed multiplier.',
            '**Auto-retry on network hiccups**: model requests that fail before a response arrives due to transient network errors (e.g. ECONNRESET, connection cut by an intermediary) are retried automatically up to 2 times (about 0.6s / 1.2s apart), so random events and proactive messages no longer fail on a single hiccup; once a response arrives, the request is never repeated, and user interruption/timeout is not retried.',
          ],
        },
      ],
    },
  ],
};

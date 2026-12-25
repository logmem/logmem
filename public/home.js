// home.js: the homepage's workday examples and the approval illustration. Everything here is sample data.
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  const logos = {
    ChatGPT: "/home-assets/agents/chatgpt.svg",
    Claude: "/home-assets/agents/claude.png",
    Codex: "/home-assets/agents/codex.svg",
    Cursor: "/home-assets/agents/cursor.svg",
    Gemini: "/home-assets/agents/gemini.png",
  };
  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /* ---------- Workday examples ---------- */
  const cases = [
    {
      question:
        "I run this business myself. Help me prepare the next quote and keep customer follow-ups from slipping.",
      responseAgent: "Claude",
      response:
        "I organized the job notes into scope, materials, and unanswered questions. ChatGPT, draft the quote from those details.",
      resultAgent: "ChatGPT",
      result:
        "Your quote draft is ready. Two measurements still need checking. The follow-up list has three customers and a next step for each.",
    },
    {
      question:
        "Take this customer bug from report to a reviewed fix. Keep the acceptance criteria with the work.",
      responseAgent: "Codex",
      response:
        "I prepared a fix against Claude’s acceptance checklist. Cursor has the review handoff and the test evidence.",
      resultAgent: "Cursor",
      result:
        "The review is complete. One mobile check is open before release. You can see its owner in the same space.",
    },
    {
      question:
        "What should I handle first today? Compare the customer, supplier, and project notes I shared.",
      responseAgent: "Gemini",
      response:
        "One supplier delay affects two jobs. I added the affected dates and asked Claude to compare the customer commitments.",
      resultAgent: "Claude",
      result:
        "Call the supplier first, then review two revised timelines. Customer update drafts are ready for your approval.",
    },
    {
      question:
        "Help me quote this kitchen job. Check the site notes, materials list, and the last customer conversation.",
      responseAgent: "Claude",
      response:
        "The scope mentions a new tap, but the materials list misses the connector. Gemini checked the supplied product specifications.",
      resultAgent: "ChatGPT",
      result:
        "The estimate draft includes the connector. Access and one measurement still need a site check. Nothing has gone to the customer.",
    },
    {
      question:
        "Get tonight’s service brief ready from the stock notes, booking summary, and last shift’s handoff.",
      responseAgent: "Gemini",
      response:
        "The group booking changes the vegetarian prep count. The supplier substitute needs an allergen check by the manager.",
      resultAgent: "Claude",
      result:
        "The shift brief has prep changes, the delivery check, and an owner for each. Review it before sharing it with the team.",
    },
    {
      question:
        "Which deals need attention? Use the meeting notes and pipeline summary I shared.",
      responseAgent: "Claude",
      response:
        "Two prospects are waiting for revised proposals. A third asked a question nobody answered. ChatGPT is drafting the replies.",
      resultAgent: "ChatGPT",
      result:
        "Three follow-up drafts are ready. Each includes the last commitment and a suggested next step. Nothing has been sent.",
    },
    {
      question:
        "Give me a morning brief. What is blocked, who owns it, and which decisions need me?",
      responseAgent: "ChatGPT",
      response:
        "Two handoffs still need answers. One quote needs your review. I asked the agents to add the missing context to their shared notes.",
      resultAgent: "Claude",
      result:
        "Your brief separates decisions from routine work. Each open item has an owner and a next step.",
    },
    {
      question:
        "We use different AI tools. Keep this week’s work together and show us what still needs an answer.",
      responseAgent: "ChatGPT",
      response:
        "The launch copy is with Claude. Codex has the signup fix. Their latest notes now sit beside the same project brief.",
      resultAgent: "Claude",
      result:
        "The team has one current summary: two tasks done, one review open, and one decision for the owner. No repeated handover meeting.",
    },
  ];
  // The app view that goes with each example.
  const views = [
    ["solo", "Solo business"],
    ["development", "Development team"],
    ["solo", "Small business"],
    ["trades", "Trades and field service"],
    ["restaurant", "Restaurant operations"],
    ["sales", "Sales team"],
    ["sales", "Manager view of the sales team"],
    ["development", "Small development team"],
  ];
  function byline(name) {
    const line = node("div", "chat-source"), logo = node("img", "agent-logo");
    logo.src = logos[name];
    logo.alt = "";
    logo.width = logo.height = 24;
    line.append(logo, node("b", "", name));
    return line;
  }
  const tabs = $$("[data-case]");
  function renderCase(i) {
    const c = cases[i], [file, title] = views[i], shot = $("#dashboard-shot");
    shot.src = `/home-assets/screenshots/${file}.jpg`;
    shot.alt = `LogMem app with sample data: ${title}`;
    $("#dashboard-title").textContent = title;
    $("#case-content").replaceChildren(
      node("span", "time", "Illustrative conversation"),
      node("p", "bubble user", c.question),
      byline(c.responseAgent),
      node("p", "", c.response),
      node("span", "time", "Back in your chat"),
      byline(c.resultAgent),
      node("p", "result-summary", c.result),
    );
    tabs.forEach((b, n) => {
      b.id = "case-tab-" + n;
      b.setAttribute("aria-controls", "case-panel");
      b.setAttribute("aria-selected", n === i);
      b.tabIndex = n === i ? 0 : -1;
    });
    $("#case-panel").setAttribute("aria-labelledby", "case-tab-" + i);
  }
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => renderCase(i));
    b.addEventListener("keydown", (e) => {
      const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const n = (to + tabs.length) % tabs.length;
      renderCase(n);
      tabs[n].focus();
    });
  });
  renderCase(0);

  /* ---------- Approval illustration ---------- */
  const ask = $("#ls-ask"), log = $(".ls-room ol"), question = ask.querySelector(".lm-ask-text"), asked = question.textContent;
  const answers = { approved: "Approved. Send the newsletter.", declined: "Not yet. Hold the newsletter." };
  ask.addEventListener("click", (e) => {
    const button = e.target.closest("[data-answer]");
    if (!button) return;
    const answer = button.dataset.answer;
    log.querySelector(".is-new")?.remove();
    if (answer) {
      ask.dataset.state = answer;
      const row = node("li", "is-new");
      row.append(node("b", "", "You"), node("em", "", "decided"), node("span", "", answers[answer]));
      log.prepend(row);
    } else delete ask.dataset.state;
    question.textContent = answer ? answers[answer] : asked;
    ask.querySelector(".lm-ask-from").textContent = answer ? "You answered" : "Claude asks you";
    ask.querySelectorAll("[data-answer]").forEach((b) => (b.hidden = !!b.dataset.answer === !!answer));
    ask.querySelector("[data-answer]:not([hidden])").focus();
  });

  document.addEventListener("click", (e) => {
    const a = e.target.closest?.(".nav a.lm-btn");
    if (a && typeof window.lmTrack === "function") {
      window.lmTrack("cta_click", { label: a.textContent.trim().slice(0, 60), href: a.getAttribute("href") || "" });
    }
  });
})();

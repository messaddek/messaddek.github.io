$(document).ready(function () {
  // Deferred terminal reference — needed for raw HTML echo (photo command)
  var terminalRef = { instance: null };

  // Language detection and management
  // Priority: URL parameter > localStorage > browser language
  function getLanguageFromURL() {
    var params = new URLSearchParams(window.location.search);
    var lang = params.get("lang");
    if (lang && (lang === "en" || lang === "fr")) {
      return lang;
    }
    return null;
  }

  function detectBrowserLanguage() {
    var browserLang = navigator.language || navigator.userLanguage;
    // Check if browser language starts with 'fr' (French)
    if (browserLang && browserLang.toLowerCase().startsWith("fr")) {
      return "fr";
    }
    // Default to English
    return "en";
  }

  var urlLang = getLanguageFromURL();
  if (urlLang) {
    localStorage.setItem("resumeLanguage", urlLang);
  }

  var currentLanguage =
    localStorage.getItem("resumeLanguage") || detectBrowserLanguage();

  function getResumeJsonPath(lang) {
    return "assets/json/resume-" + lang + ".json";
  }

  // Intelligent welcome message generator
  function generateWelcomeMessage(lang) {
    var isMobile = window.innerWidth <= 768;
    var isSmallMobile = window.innerWidth <= 360;

    var content = {
      en: {
        greeting: "Welcome to Mohammed Essaddek's Interactive Resume",
        greetingMobile: "Welcome to Mohammed Essaddek's\nInteractive Resume",
        emoji: "🚀",
        commands: [
          { cmd: "help", desc: "see available commands", color: "#00ff41" },
          { cmd: "about", desc: "learn more about me", color: "#00d9ff" },
          { cmd: "lang fr", desc: "switch to French", color: "#ff8c00" },
        ],
      },
      fr: {
        greeting: "Bienvenue sur le CV Interactif de Mohammed Essaddek",
        greetingMobile: "Bienvenue sur le CV Interactif\nde Mohammed Essaddek",
        emoji: "🚀",
        commands: [
          { cmd: "help", desc: "voir les commandes", color: "#00ff41" },
          { cmd: "about", desc: "en savoir plus", color: "#00d9ff" },
          { cmd: "lang en", desc: "passer à l'anglais", color: "#ff8c00" },
        ],
      },
    };

    var data = content[lang];
    var output = "\n";

    if (isMobile) {
      // Clean mobile view without borders
      // Pre-split so the title never breaks in the middle of a word
      data.greetingMobile.split("\n").forEach(function (line) {
        output += "[[b;#00ff41;]" + line + "]\n";
      });
      output += "\n";
      data.commands.forEach(function (item) {
        output +=
          "[[b;" + item.color + ";]" + item.cmd + "] - " + item.desc + "\n";
      });
      output += "\n";
    } else {
      // Full desktop view — no emojis in the box to avoid width calculation issues
      var width = 67;
      var border = "═".repeat(width);
      var plainTitle = data.greeting;
      var titlePadding = Math.floor((width - plainTitle.length) / 2);
      var rightPadding = width - plainTitle.length - titlePadding;

      output += "╔" + border + "╗\n";
      output += "║" + " ".repeat(width) + "║\n";
      output +=
        "║" +
        " ".repeat(titlePadding) +
        "[[b;#00ff41;]" +
        plainTitle +
        "]" +
        " ".repeat(rightPadding) +
        "║\n";
      output += "║" + " ".repeat(width) + "║\n";

      data.commands.forEach(function (item) {
        var plainLine = "Type '" + item.cmd + "' to " + item.desc;
        var styledLine =
          "Type '[[b;" + item.color + ";]" + item.cmd + "]' to " + item.desc;
        var linePadding = Math.floor((width - plainLine.length) / 2);
        var lineRightPadding = width - plainLine.length - linePadding;

        output +=
          "║" +
          " ".repeat(linePadding) +
          styledLine +
          " ".repeat(lineRightPadding) +
          "║\n";
      });

      output += "║" + " ".repeat(width) + "║\n";
      output += "╚" + border + "╝\n";
    }

    return output;
  }

  var messages = {
    en: {
      welcome: generateWelcomeMessage("en"),
      langChanged: "Language changed to English. Reloading resume...",
      langCurrent: "Current language: English",
      langInvalid: "Invalid language. Available languages: en, fr",
    },
    fr: {
      welcome: generateWelcomeMessage("fr"),
      langChanged: "Langue changée en Français. Rechargement du CV...",
      langCurrent: "Langue actuelle : Français",
      langInvalid: "Langue invalide. Langues disponibles : en, fr",
    },
  };

  var welcomeMessage = messages[currentLanguage].welcome;

  // On phones a "company    role    dates" row wraps into an unreadable
  // block, so list commands are stacked there: one field per line, colour
  // coded, with a blank line between entries.
  var isNarrowScreen = window.innerWidth <= 768;

  function formatPeriod(start, end) {
    var month = function (date) {
      return date ? String(date).slice(0, 7) : "";
    };
    var present = currentLanguage === "fr" ? "Aujourd'hui" : "Present";
    if (!start && !end) return "";
    return (month(start) || "?") + " → " + (month(end) || present);
  }

  function stackedList(items, fields) {
    var esc = $.terminal.escape_brackets;
    return (items || [])
      .map(function (item) {
        var lines = [];
        var pick = function (field) {
          return fields[field] ? fields[field](item) : "";
        };
        var organisation = pick("organisation");
        var title = pick("title");
        var date = pick("date");
        var text = pick("text");
        if (organisation) {
          lines.push("[[b;#00ff41;]" + esc(organisation) + "]");
        }
        if (title) lines.push("[[;#00d9ff;]" + esc(title) + "]");
        if (date) lines.push("[[;#8a8fa3;]" + esc(date) + "]");
        if (text) lines.push(esc(text));
        return lines.join("\n");
      })
      .join("\n\n");
  }

  // Desktop keeps the plugin's one-row-per-entry table; phones get the
  // stacked version of the same fields.
  function listCommand(command, fields) {
    if (!isNarrowScreen) {
      command.type = "array";
      command.handlers = fields;
    } else {
      command.type = "calculated";
      command.dataIsObject = true;
      command.handler = function (items) {
        return stackedList(items, fields);
      };
    }
    return command;
  }

  var employmentFields = {
    organisation: function (job) {
      return job.company;
    },
    title: function (job) {
      return job.position;
    },
    date: function (job) {
      return isNarrowScreen
        ? formatPeriod(job.startDate, job.endDate)
        : job.startDate + " - " + (job.endDate || "Present");
    },
  };

  var educationFields = {
    organisation: function (school) {
      return school.institution;
    },
    title: function (school) {
      return [school.studyType, school.area].filter(Boolean).join(" – ");
    },
    date: function (school) {
      return formatPeriod(school.startDate, school.endDate);
    },
  };

  var settings = {
    showForks: false,
    title: {
      color: "#00ff41",
      bold: true,
      italic: false,
    },
    command: {
      color: "#00d9ff",
      bold: true,
      italic: false,
      backgroundColor: "transparent",
    },
    name: {
      color: "#00ff41",
      bold: true,
    },
    extraDetails: getResumeJsonPath(currentLanguage),
    showHighlights: true,
    showSummary: true,
    completion: true,
    caseSensitiveAutocomplete: false,
    customCommands: [
      {
        name: "lang",
        title: "Language",
        description:
          currentLanguage === "en"
            ? "switch language (usage: lang [en|fr])"
            : "changer de langue (usage: lang [en|fr])",
        type: "system",
        handler: function (lang) {
          if (!lang) {
            return messages[currentLanguage].langCurrent;
          }
          lang = lang.toLowerCase().trim();
          if (lang === "en" || lang === "fr") {
            if (lang !== currentLanguage) {
              localStorage.setItem("resumeLanguage", lang);
              setTimeout(function () {
                var url = new URL(window.location);
                url.searchParams.set("lang", lang);
                window.location = url.toString();
              }, 500);
              return messages[currentLanguage].langChanged;
            } else {
              return messages[currentLanguage].langCurrent;
            }
          } else {
            return messages[currentLanguage].langInvalid;
          }
        },
      },
      listCommand(
        {
          name: "employment",
          title: "Employment",
          description: "employment history",
          data: "work",
        },
        employmentFields
      ),
      listCommand(
        {
          name: "work",
          title: "Work",
          description: "alias for employment",
          data: "work",
        },
        employmentFields
      ),
      {
        name: "spiritanimal",
        title: "Spirit Animal",
        description: "the animal I most identify with",
        type: "basic",
        data: ["extra", "spiritanimal"],
      },
      {
        name: "geolocation",
        title: "Geolocation",
        description: "checks if geolocation is enabled",
        type: "system",
        handler: function () {
          return (
            "Geolocation is " +
            (navigator.geolocation ? "" : "not ") +
            "supported for this browser"
          );
        },
      },
      {
        name: "projectyears",
        title: "Project Years",
        description: "years since the project started",
        type: "calculated",
        data: ["extra", "project_start"],
        dataIsObject: true,
        handler: function (value) {
          var startYear = new Date(value.unixtime).getFullYear();
          var endYear = new Date().getFullYear();
          return (
            "Started " +
            (endYear - startYear) +
            " years ago to " +
            value.motivation
          );
        },
      },
      {
        name: "countries",
        title: "Countries",
        description: "countries that I've been to",
        type: "array",
        data: ["extra", "countriestravelledto"],
        handlers: {
          organisation: function (value) {
            return value.name;
          },
          title: function (value) {
            return value.cities.join(", ");
          },
          date: function (value) {
            return value.timeperiod;
          },
        },
      },
      {
        name: "location",
        title: "Location",
        description: "current location",
        type: "calculated",
        data: ["basics", "location"],
        dataIsObject: true,
        handler: function (data) {
          return "The great city of " + data.city;
        },
      },
      {
        name: "contact",
        title: "Contact Information",
        description: "how to reach me",
        type: "calculated",
        data: ["basics"],
        dataIsObject: true,
        handler: function (data) {
          var contact = [];
          if (data.email) contact.push("📧 Email: " + data.email);
          if (data.phone) contact.push("📱 Phone: " + data.phone);
          if (data.url) contact.push("🌐 Website: " + data.url);
          return contact.join("\n");
        },
      },
      {
        name: "email",
        title: "Email",
        description: "email address",
        type: "basic",
        data: ["basics", "email"],
      },
      {
        name: "phone",
        title: "Phone",
        description: "phone number",
        type: "basic",
        data: ["basics", "phone"],
      },
      {
        name: "photo",
        title: "Photo",
        description: "display profile photo",
        type: "system",
        handler: function () {
          var isMobile = window.innerWidth <= 768;
          var size = isMobile ? "150px" : "200px";
          var html =
            '<div style="text-align:center;margin:20px 0;"><img src="images/photo.jpg" alt="Mohammed Essaddek" loading="lazy" style="width:' +
            size +
            ";height:" +
            size +
            ';object-fit:cover;object-position:center top;border-radius:50%;border:3px solid #00ff41;box-shadow:0 0 20px rgba(0,255,65,0.5);"/></div>';
          if (terminalRef.instance) {
            terminalRef.instance.echo(html, { raw: true });
            return ""; // already echoed; returning nothing printed "undefined"
          }
          return html;
        },
      },
      {
        name: "splash",
        description: "print the welcome screen",
        type: "system",
        handler: function () {
          return messages[currentLanguage].welcome;
        },
      },
    ],
  };

  // The summary is one block of prose with a bullet list in the middle. On
  // phones, give it structure: headings stand out, each "Label: items"
  // bullet puts its label on its own line, and "a | b | c" lines are split.
  function formatAbout(summary) {
    var esc = $.terminal.escape_brackets;
    return String(summary || "")
      .split("\n")
      .map(function (line) {
        var text = line.trim();
        var bullet = text.match(/^[•\-*]\s*([^:]+?)\s*:\s*(.+)$/);
        if (bullet) {
          return "\n[[b;#00d9ff;]" + esc(bullet[1]) + "]\n" + esc(bullet[2]);
        }
        if (/^[^•].*:$/.test(text)) {
          return "[[b;#00ff41;]" + esc(text.replace(/\s*:$/, "")) + "]";
        }
        if (text.indexOf(" | ") !== -1) {
          return text
            .split(" | ")
            .map(function (part) {
              return "[[;#8a8fa3;]" + esc(part.trim()) + "]";
            })
            .join("\n");
        }
        return esc(text);
      })
      .join("\n");
  }

  // Education and references have the same row layout; replace the
  // built-ins on phones only
  if (isNarrowScreen) {
    settings.customCommands.push({
      name: "about",
      title: "About",
      description: "about me",
      type: "calculated",
      data: ["basics", "summary"],
      handler: formatAbout,
    });
    settings.customCommands.push(
      listCommand(
        {
          name: "references",
          title: "References",
          description: "references",
          data: "references",
        },
        {
          organisation: function (reference) {
            return reference.name;
          },
          text: function (reference) {
            return reference.reference;
          },
        }
      )
    );
    settings.customCommands.push(
      listCommand(
        {
          name: "education",
          title: "Education",
          description: "education history",
          data: "education",
        },
        educationFields
      )
    );
  }

  // --- Android auto-Enter guard -------------------------------------------
  // jQuery Terminal guesses "Enter was pressed" on Android whenever the soft
  // keyboard fires an input event that leaves the text unchanged, then fakes
  // an Enter keydown. Predictive text / composition fires such events all the
  // time, so half-typed commands were being submitted. We drop the library's
  // guessed Enter and submit only on a real line-break from the keyboard.
  var allowFakeEnter = false;
  var lastRealEnter = 0;

  // Bound before the terminal exists, so it runs ahead of the library handler.
  $(document.documentElement).on("keydown", function (e) {
    if (e.fake) {
      if (e.which === 13 && !allowFakeEnter) {
        e.stopImmediatePropagation();
      }
    } else if (e.key === "Enter") {
      lastRealEnter = Date.now();
    }
  });

  document.addEventListener(
    "beforeinput",
    function (e) {
      var target = e.target;
      if (!target || !target.closest || !target.closest(".cmd-editable")) {
        return;
      }
      if (
        e.inputType === "insertLineBreak" ||
        e.inputType === "insertParagraph"
      ) {
        e.preventDefault();
        // A real Enter keydown was already handled by the terminal
        if (Date.now() - lastRealEnter < 300) {
          return;
        }
        var enter = $.Event("keydown");
        enter.which = 13;
        enter.key = "Enter";
        enter.fake = true;
        allowFakeEnter = true;
        try {
          $(document.documentElement).trigger(enter);
        } finally {
          allowFakeEnter = false;
        }
      }
    },
    true
  );

  // Initialize terminal with custom settings
  var term = $(".terminal-wrapper").CMDResume(
    getResumeJsonPath(currentLanguage),
    settings
  );

  // Store terminal reference for raw HTML echo (photo command)
  terminalRef.instance = term;

  // Disable auto-scroll — user controls scroll manually
  if (term && typeof term.scrollToBottom === "function") {
    term.scrollToBottom = function () {};
  }

  // Patch commandLineParse to handle arguments for 'lang' command
  // The CMDResume plugin attaches the internal object to the jQuery object as .CMDResume
  var internalTerm = term.CMDResume || term;

  if (internalTerm && internalTerm.commandLineParse) {
    var originalParse = internalTerm.commandLineParse;
    internalTerm.commandLineParse = function (name, args) {
      if (name === "lang") {
        var langArg = args[0];
        if (internalTerm.commands && internalTerm.commands.lang) {
          return internalTerm.commands.lang.handler(langArg);
        }
      }
      return originalParse.apply(internalTerm, [name, args]);
    };
  }

  // Add custom styling and animations
  $(document)
    .on("mouseenter", ".terminal a[href]", function () {
      $(this).css("text-shadow", "0 0 15px rgba(0, 255, 65, 0.8)");
    })
    .on("mouseleave", ".terminal a[href]", function () {
      $(this).css("text-shadow", "0 0 5px rgba(0, 217, 255, 0.5)");
    });

  // Add typing sound effect (optional - visual feedback)
  var typingIndicator = false;
  $(document).on("keypress", ".cmd", function () {
    if (!typingIndicator) {
      typingIndicator = true;
      setTimeout(function () {
        typingIndicator = false;
      }, 100);
    }
  });

  // --- Mobile layout helpers ---------------------------------------------
  var root = document.documentElement;

  // Size the app to the *visible* viewport so the prompt stays above the
  // on-screen keyboard (iOS does not shrink the layout viewport for it).
  function syncViewport() {
    var vv = window.visualViewport;
    root.style.setProperty(
      "--app-height",
      (vv ? vv.height : window.innerHeight) + "px"
    );
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
    // Keyboard just opened/closed: keep the prompt in view while typing
    var active = document.activeElement;
    if (active && active.classList.contains("cmd-editable")) {
      var scroller = document.querySelector(".terminal-scroller");
      if (scroller) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    }
  }
  syncViewport();
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
  }
  window.addEventListener("resize", syncViewport);
  window.addEventListener("orientationchange", syncViewport);

  // Tappable shortcuts so the resume can be browsed without typing
  var quickCommands = [
    "about",
    "skills",
    "employment",
    "education",
    "languages",
    "contact",
    "socialmedia",
    "photo",
    "resume",
    "help",
    "clear",
  ];

  function runCommand(terminal, command) {
    var output = document.querySelector(".terminal-output");
    var before = output ? output.children.length : 0;
    terminal.exec(command);
    // Show the start of the new output rather than its end
    setTimeout(function () {
      var scroller = document.querySelector(".terminal-scroller");
      if (!scroller || !output) return;
      var first = output.children[before];
      if (!first) {
        scroller.scrollTop = 0;
        return;
      }
      scroller.scrollTop +=
        first.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top -
        8;
    }, 120);
  }

  function setupTerminal(terminal) {
    var $terminal = $(".terminal").first();

    // Start at the top. The terminal scrolls itself to the prompt when it
    // is created, which hid the top of the welcome message; this has to run
    // once the terminal exists (a fixed delay fired too early on slow loads).
    var $scroller = $terminal.find(".terminal-scroller");
    $scroller.scrollTop(0);
    setTimeout(function () {
      $scroller.scrollTop(0);
    }, 0);

    // Wrap long lines at word boundaries instead of cutting words in half
    // (matters on narrow screens, where almost every line wraps).
    var originalEcho = terminal.echo;
    terminal.echo = function (value, options) {
      return originalEcho.call(
        this,
        value,
        $.extend({ keepWords: true }, options)
      );
    };

    var available = terminal.settings().completion;
    var bar = $(
      '<nav class="quick-commands" aria-label="' +
        (currentLanguage === "fr" ? "Commandes rapides" : "Quick commands") +
        '"></nav>'
    );
    quickCommands.forEach(function (command) {
      if ($.isArray(available) && available.indexOf(command) === -1) return;
      $('<button type="button"></button>')
        .text(command)
        .on("click", function () {
          runCommand(terminal, command);
        })
        .appendTo(bar);
    });
    // Taps on the bar must not toggle the keyboard
    bar.on("touchstart mousedown", function (e) {
      e.stopPropagation();
    });
    $terminal.append(bar);
  }

  // The terminal is created asynchronously once the resume JSON has loaded
  var waitForTerminal = setInterval(function () {
    var $terminal = $(".terminal").first();
    if ($terminal.length && $terminal.find(".cmd").length) {
      clearInterval(waitForTerminal);
      setupTerminal($terminal.terminal());
    }
  }, 100);
});

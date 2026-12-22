# Chirami

**Follow the thought without losing your place.** A browser extension for Chrome and Firefox.

You're writing an email. A thought pops up, you open a tab to check it, and 40 minutes later the email still isn't sent. Chirami doesn't block the thought. It lets you look at it in a small window, then takes you back.

*Chirami* (チラ見) is Japanese for a quick glance.

![Looking something up in a small window beside an email](docs/peek.png)

## How it works

| Do this | What happens |
|---|---|
| `Alt+J` | Opens the thought box |
| `Enter` | Looks it up in a small window |
| `Shift+Enter` | Parks it for later |
| `Esc` | Closes the box |

In the small window, **Done** takes you back, **Later** parks the page, and **Make it a tab** opens it fully with a "Back to" button.

![The thought box over an email](docs/box.png)

Parked thoughts wait in the toolbar panel, three at a time. Ones you leave alone fade after 14 days, and you can bring them back.

![Parked thoughts in the toolbar panel](docs/panel.png)

## Privacy

No account, no server, no tracking. Thoughts stay in your browser, and searches go to your own default search engine. Chirami asks for access to all websites so it can show its box and buttons on the page you're using. See [PRIVACY.md](PRIVACY.md).

## Install from source

You need [Node.js](https://nodejs.org) 22.

```
npm ci
npm run build
```

**Chrome:** open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose `dist`.

**Firefox 140 or newer:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `dist-firefox/manifest.json`. Firefox removes it when it closes.

Refresh any tabs you already had open. You can change the shortcut from the panel, under **Settings**.

## Contributing

Bug reports and small fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[GPL-3.0](LICENSE). Copyright (C) 2026 Michael Getachew.

Chirami includes [React](https://react.dev) (MIT) and the [Zen Kaku Gothic New](https://github.com/googlefonts/zen-kakugothic) font (SIL Open Font License 1.1).

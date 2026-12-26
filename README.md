# AoA Studio

Live: https://www.alienonape.com

3D avatar studio for the Alien on Ape collection: view tokens, try poses and emotes, and explore studio scenes.

## Local development

```bash
npm install
npm run build
python3 -m http.server 8080
```

Open http://localhost:8080. The production build is produced by `npm run build`.

Avatar models and some scene assets are loaded from the public Alien on Ape asset host at runtime.

## License

MIT. See [LICENSE](LICENSE).

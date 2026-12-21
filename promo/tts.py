"""ElevenLabs로 내레이션 mp3를 만든다. 키와 목소리 ID는 환경변수로만 받는다(파일에 저장하지 않음)."""
import json, os, sys, urllib.request, urllib.error

key = os.environ["ELEVENLABS_API_KEY"]
voice = os.environ["ELEVENLABS_VOICE_ID"]
text = sys.argv[1]
out = sys.argv[2]

req = urllib.request.Request(
    f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
    data=json.dumps({"text": text, "model_id": "eleven_multilingual_v2",
                     "voice_settings": {"stability": 0.5, "similarity_boost": 0.8}}).encode("utf-8"),
    headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
)
try:
    with urllib.request.urlopen(req, timeout=60) as r, open(out, "wb") as f:
        f.write(r.read())
    print("saved", out, os.path.getsize(out), "bytes")
except urllib.error.HTTPError as e:
    print("HTTP", e.code, e.read().decode("utf-8", "replace")[:400])
    sys.exit(1)

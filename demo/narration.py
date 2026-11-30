"""Makes the voiceover (Gnani TTS, English, Hindi and Gujarati) and the farmer's line for the live scenes.

Output goes to MEDIA as {lang}_{scene}.wav (English keeps its plain names) and farmer_{lang}.wav at 48 kHz.
"""
import asyncio
import subprocess
import sys
from pathlib import Path

import httpx

sys.path.insert(0, "/home/luv/Projects/kisan-haq/voice")
from server import _read_env_file  # noqa: E402
from kisan_voice.gnani import GnaniConfig, synthesize, pcm_to_wav  # noqa: E402

REPO = Path("/home/luv/Projects/kisan-haq")
MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/demo")
SCRIPTS = {
    "hi-IN": {
        "s1_title": "यह है किसान हक़। फसल के नुकसान की बात बोलिए। रिपोर्ट पाइए।",
        "s2_problem": "जब तूफ़ान से किसान की फसल बर्बाद होती है, तो PMFBY उन्हें रिपोर्ट करने के लिए 72 घंटे देता है। फॉर्म और हेल्पलाइन ज़्यादातर अंग्रेज़ी में होते हैं, और कई किसान टाइप नहीं कर सकते। एक चूकी हुई समय-सीमा से दावा खतरे में पड़ सकता है।",
        "s3_solution": "किसान हक़ हिन्दी, गुजराती और अंग्रेज़ी में काम करता है। किसान बोलता है। ऐप वही पूछता है जो बाकी है, सब दोहराकर सुनाता है, और आपकी हाँ के बिना कुछ नहीं बनाता।",
        "s4_voice": "स्पीक दबाइए, और किसान हिन्दी में जवाब देता है। गनी की speech recognition शब्दों को लिखे हुए पाठ में बदलती है, और जवाब फॉर्म भर देता है।",
        "s5_typed": "सुधार आसान है। नहीं, तीन बीघा कहने से सिर्फ रकबा बदलता है। किसान की पुष्टि होने तक कुछ नहीं बनता।",
        "s6_report": "रिपोर्ट में 72 घंटे की गिनती रहती है। अगर किसान का PMFBY बीमा है, तो ऐप बताता है कहाँ रिपोर्ट करें: Crop Insurance ऐप, या हेल्पलाइन 14447। ऐप दावा दर्ज नहीं करता।",
        "s7_tech": "अंदर की बात: Pipecat voice pipeline, Gnani के speech मॉडल, कठिन जवाबों के लिए Gemini का बैकअप, और एक dialog state machine जिसे कोई मॉडल नहीं बदल सकता। रिपोर्ट किसान के फ़ोन पर रहती है।",
        "s8_close": "किसान हक़। बोलिए। समय पर रिपोर्ट कीजिए।",
        "farmer": "कल बारिश से दो बीघा कपास खराब हो गया।",
    },
    "gu-IN": {
        "s1_title": "આ છે કિસાન હક. પાકના નુકસાનની વાત બોલો. રિપોર્ટ મેળવો.",
        "s2_problem": "જ્યારે વાવાઝોડું ખેડૂતનો પાક બગાડે છે, ત્યારે PMFBY તેમને રિપોર્ટ કરવા 72 કલાક આપે છે. ફોર્મ અને હેલ્પલાઇન મોટે ભાગે અંગ્રેજીમાં હોય છે, અને ઘણા ખેડૂતો ટાઇપ કરી શકતા નથી. ચૂકી ગયેલી સમય-મર્યાદા દાવાને જોખમમાં મૂકી શકે છે.",
        "s3_solution": "કિસાન હક ગુજરાતી, હિન્દી અને અંગ્રેજીમાં કામ કરે છે. ખેડૂત બોલે છે. એપ ફક્ત જે બાકી છે તે પૂછે છે, બધું ફરી વાંચીને સંભળાવે છે, અને તમારી હા વગર કંઈ બનાવતી નથી.",
        "s4_voice": "સ્પીક દબાવો, અને ખેડૂત ગુજરાતીમાં જવાબ આપે છે. ગાની સ્પીચ રેકગ્નિશન શબ્દોને લખાણમાં ફેરવે છે, અને જવાબ ફોર્મ ભરે છે.",
        "s5_typed": "સુધારો સરળ છે. ના, ત્રણ વીઘા કહેવાથી ફક્ત વિસ્તાર બદલાય છે. ખેડૂતની પુષ્ટિ સુધી કંઈ બનતું નથી.",
        "s6_report": "રિપોર્ટમાં 72 કલાકની ગણતરી રહે છે. જો ખેડૂતનો PMFBY વીમો હોય, તો એપ કહે છે ક્યાં જાણ કરવી: Crop Insurance એપ, અથવા હેલ્પલાઇન 14447. એપ દાવો નોંધતી નથી.",
        "s7_tech": "અંદરની વાત: Pipecat voice pipeline, Gnani ના speech મોડેલ, અઘરા જવાબો માટે Gemini નો બેકઅપ, અને એક dialog state machine જેને કોઈ મોડેલ બદલી શકતું નથી. રિપોર્ટ ખેડૂતના ફોન પર રહે છે.",
        "s8_close": "કિસાન હક. બોલો. સમયસર રિપોર્ટ કરો.",
        "farmer": "ગઇકાલે વરસાદથી બે વીઘા કપાસ બગડી ગયો.",
    },
}


async def make(lang: str) -> None:
    key = _read_env_file(REPO / ".env")["GNANI_API_KEY"]
    cfg = GnaniConfig(api_key=key, tts_model="timbre-v3.0", tts_voice="Shivani")
    prefix = lang.split("-")[0] + "_"
    async with httpx.AsyncClient() as http:
        for name, text in SCRIPTS[lang].items():
            if name == "farmer":
                continue
            pcm = await synthesize(http, cfg, text, lang)
            (MEDIA / f"{prefix}{name}.wav").write_bytes(pcm_to_wav(pcm))
            print(prefix + name, round(len(pcm) / 32000, 1), "s")
        if lang != "hi-IN":
            pcm = await synthesize(http, cfg, SCRIPTS[lang]["farmer"], lang)
            raw = MEDIA / f"farmer_{prefix[:-1]}_16k.wav"
            raw.write_bytes(pcm_to_wav(b"\x00\x00" * 4800 + pcm + b"\x00\x00" * 16000 * 2))
            out = MEDIA / f"farmer_{prefix[:-1]}.wav"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-ar", "48000", "-ac", "1", "-sample_fmt", "s16", str(out)], check=True)
            print("farmer", prefix[:-1], out.name)


async def main() -> None:
    await make("hi-IN")
    await make("gu-IN")


if __name__ == "__main__":
    asyncio.run(main())

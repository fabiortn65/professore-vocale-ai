import os
import shutil
from typing import List, Dict, Any, Optional

CUSTOM_VOICES_DIR = os.path.join(os.path.dirname(__file__), "custom_voices")
os.makedirs(CUSTOM_VOICES_DIR, exist_ok=True)

class FreeVoiceCloner:
    """
    Gestisce la clonazione vocale gratuita senza ElevenLabs:
    - Salva campioni audio di riferimento locali (.wav / .mp3)
    - Utilizza modelli Open-Source (F5-TTS / XTTS-v2) tramite client accelerato o fallback
    """

    @staticmethod
    def list_custom_voices() -> List[Dict[str, str]]:
        voices = []
        if not os.path.exists(CUSTOM_VOICES_DIR):
            return voices
        for name in os.listdir(CUSTOM_VOICES_DIR):
            vpath = os.path.join(CUSTOM_VOICES_DIR, name)
            if os.path.isdir(vpath):
                sample_file = None
                for f in os.listdir(vpath):
                    if f.lower().endswith(('.wav', '.mp3', '.m4a', '.ogg')):
                        sample_file = f
                        break
                if sample_file:
                    voices.append({
                        "id": name,
                        "name": name.replace('_', ' ').title(),
                        "file": sample_file
                    })
        return voices

    @staticmethod
    def save_reference_voice(voice_name: str, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in voice_name.strip()).lower()
        if not safe_name:
            safe_name = "voce_personalizzata"
        
        target_dir = os.path.join(CUSTOM_VOICES_DIR, safe_name)
        os.makedirs(target_dir, exist_ok=True)

        ext = os.path.splitext(filename)[1].lower() or ".wav"
        target_path = os.path.join(target_dir, f"sample{ext}")
        with open(target_path, "wb") as f:
            f.write(file_bytes)

        return {
            "status": "success",
            "id": safe_name,
            "name": voice_name,
            "file": target_path
        }

    @staticmethod
    def get_voice_sample_path(voice_id: str) -> Optional[str]:
        target_dir = os.path.join(CUSTOM_VOICES_DIR, voice_id)
        if not os.path.exists(target_dir):
            return None
        for f in os.listdir(target_dir):
            if f.lower().endswith(('.wav', '.mp3', '.m4a', '.ogg')):
                return os.path.join(target_dir, f)
        return None

    @staticmethod
    def generate_cloned_speech(text: str, voice_id: str) -> Optional[bytes]:
        """
        Genera l'audio clonando la voce dal campione audio fornito.
        Usa F5-TTS / XTTS-v2 zero-shot inference.
        """
        sample_path = FreeVoiceCloner.get_voice_sample_path(voice_id)
        if not sample_path:
            return None

        # Tentativo con gradio_client su F5-TTS Space pubblico ad alta velocità (gratuito)
        try:
            from gradio_client import Client, handle_file
            client = Client("mrfakename/E2-F5-TTS", verbose=False)
            result = client.predict(
                ref_audio_input=handle_file(sample_path),
                ref_text_input="",
                gen_text_input=text[:400],
                remove_silence=True,
                cross_fade_duration_slider=0.15,
                nfe_slider=32,
                speed_slider=1.0,
                api_name="/basic_tts"
            )
            # result è il percorso del file wav generato
            if result and os.path.exists(result):
                with open(result, "rb") as f:
                    return f.read()
        except Exception as e:
            print(f"Clonazione F5-TTS remota non disponibile o in coda ({e}).")

        return None

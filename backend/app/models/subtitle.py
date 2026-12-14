import uuid
from pydantic import BaseModel, Field
from typing import List, Optional, Union

class SubtitleItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4())[:8])
    index: int = 1
    start_time: float = Field(0.0, description="Start time in seconds")
    end_time: float = Field(0.0, description="End time in seconds")
    text: str = Field("", description="Original subtitle text")
    translated_text: Optional[str] = Field(None, description="Khmer / translated subtitle text")
    gender: str = Field("Male", description="Voice profile: Male, Female, Elder_Male, Elder_Female, Child, Deep_Villain")
    audio_status: str = Field("idle", description="idle, generating, ready, error")
    speed: float = Field(1.0, description="Playback / speech speed multiplier")
    speaker: Optional[str] = Field("Narrator", description="Speaker label")
    audio_url: Optional[str] = Field(None, description="URL or relative path to generated TTS audio")
    audio_duration: Optional[float] = Field(None, description="Duration of generated audio in seconds")
    audio_start: Optional[float] = Field(None, description="Audio start time on timeline")
    audio_end: Optional[float] = Field(None, description="Audio end time on timeline")
    base_audio_duration: Optional[float] = Field(None, description="Base audio duration before speed adjust")
    is_duration_exceeded: Optional[bool] = Field(False, description="Whether audio exceeds subtitle interval")
    audio_engine: Optional[str] = Field(None, description="TTS engine used: 'edge-tts', 'google-tts', or 'mms-offline'")
    audio_error: Optional[str] = Field(None, description="Detailed reason when audio generation fails")

    class Config:
        extra = "ignore"

class SubtitleProject(BaseModel):
    id: Optional[str] = None
    title: str = "Untitled Project"
    video_filename: Optional[str] = None
    video_url: Optional[str] = None
    items: List[SubtitleItem] = []
    source_language: str = "auto"
    target_language: str = "km"
    default_voice: str = "km-KH-PisethNeural"

class TTSGenerateItemRequest(BaseModel):
    item_id: str
    text: str
    gender: str = "Male"
    voice: Optional[str] = None
    rate: str = "+0%"
    pitch: str = "+0Hz"
    volume: str = "+0%"
    speed: float = 1.0
    target_duration: Optional[float] = None
    auto_fit: bool = True
    engine: Optional[str] = "edge-tts"  # "edge-tts" or "mms-offline"

class TTSBatchRequest(BaseModel):
    items: List[SubtitleItem]
    use_translation: bool = True
    voice_male: str = "km-KH-PisethNeural"
    voice_female: str = "km-KH-SreymomNeural"
    default_voice: Optional[str] = "km-KH-PisethNeural"
    target_field: Optional[str] = "translated_text"
    speed_stretch_fit: Optional[bool] = True
    rate: str = "+0%"
    pitch: str = "+0Hz"
    volume: str = "+0%"
    auto_fit: bool = True
    engine: Optional[str] = "edge-tts"  # "edge-tts" or "mms-offline"

    class Config:
        extra = "ignore"

class AutoSpeedFitRequest(BaseModel):
    items: List[SubtitleItem]
    max_tempo: float = 1.85
    min_slot_duration: float = 0.4

    class Config:
        extra = "ignore"

class TranslationRequest(BaseModel):
    items: List[SubtitleItem]
    source_lang: str = "auto"
    target_lang: str = "km"
    provider: str = "google_free" # "google_free", "gemini", or "nllb_offline"
    gemini_api_key: Optional[str] = None
    dub_fit: bool = True  # AI Dub-Fit timing match optimization

    class Config:
        extra = "ignore"

class DubFitRequest(BaseModel):
    items: List[SubtitleItem]
    target_lang: str = "km"
    gemini_api_key: Optional[str] = None
    provider: Optional[str] = "gemini"

    class Config:
        extra = "ignore"

class VideoBurnRequest(BaseModel):
    video_filename: str
    video_file_path: Optional[str] = None
    items: List[SubtitleItem]
    burn_subtitles: bool = True
    subtitle_mode: str = "khmer" # "khmer", "original", "none"
    subtitle_position: str = "bottom" # "bottom", "middle", "top"
    vertical_offset: int = 55
    use_translation: bool = True
    include_dubbing: bool = True
    mute_original_audio: bool = False # Mute original video audio only when dubbing with Khmer voice
    original_audio_volume: float = 1.0 # Master volume multiplier for original audio (0.0 to 2.0)
    dubbing_volume: float = 1.0 # Master volume multiplier for dubbed audio (0.0 to 2.0)
    subtitle_style: str = "modern_yellow"
    font_name: str = "Kantumruy Pro"
    font_size: int = 22
    primary_color: Optional[str] = None
    outline_color: Optional[str] = None
    background_ducking_volume: float = 0.25
    smart_ducking: bool = True
    ducking_attack: int = 40
    ducking_release: int = 350
    bgm_filename: Optional[str] = None
    bgm_volume: float = 0.3
    bgm_crossfade: bool = True
    bgm_fade_in: float = 2.0
    bgm_fade_out: float = 3.0
    enable_delogo: bool = False
    delogo_mode: str = "blur"  # "blur", "pixelate", "black_bar", "frosted"
    delogo_area: str = "bottom_subtitles"  # "bottom_subtitles", "top_banner", "top_right", "top_left", "custom"
    delogo_height_pct: float = 0.14
    delogo_x_pct: float = 0.0
    delogo_y_pct: float = 0.86
    delogo_w_pct: float = 1.0
    delogo_shape: str = "rectangle"  # "rectangle", "pill"
    enable_anti_copyright: bool = False
    anti_copyright_flip: bool = True
    anti_copyright_zoom: float = 1.03
    anti_copyright_color: bool = True
    anti_copyright_speed: float = 1.03
    mirror_horizontal: bool = False  # Independent Horizontal mirror flip (hflip)
    flip_vertical: bool = False      # Independent Vertical flip (vflip)
    rotate_angle: int = 0            # 0, 90, 180, 270 degrees
    use_amf_gpu: bool = True
    # Video Canvas & Social Media Aspect Ratio (16:9 Landscape vs 9:16 TikTok / Reels / Shorts)
    aspect_ratio: Optional[str] = "16:9"  # "16:9" or "9:16"

    # Tool 3: Watermark / Channel Logo
    add_logo_watermark: bool = False
    watermark_custom_path: Optional[str] = None
    watermark_position: str = "top_right"  # "top_right", "top_left", "bottom_right", "bottom_left", "center"
    watermark_size: int = 90
    watermark_opacity: float = 0.85
    watermark_margin: int = 20

    # Tool 4: Auto Intro / Outro & Channel Branding
    enable_intro: bool = False
    intro_video_path: Optional[str] = None
    enable_outro: bool = False
    outro_video_path: Optional[str] = None
    intro_outro_scope: str = "each"  # "each" or "full_only"

    # Tool 5: Dynamic Episode Header & Badge Overlay
    enable_episode_badge: bool = False
    episode_badge_text: Optional[str] = None
    episode_badge_position: str = "top_left"  # "top_left", "top_right", "top_center", "bottom_left", "bottom_right"
    episode_badge_style: str = "glass_pill"   # "glass_pill", "cinema_red", "gold_badge", "dark_box"
    episode_badge_font_size: int = 22
    episode_badge_duration: str = "always"    # "always" or "intro_10s"
    episode_badge_start: int = 1
    episode_badge_total: Optional[int] = None
    episode_badge_template: Optional[str] = None

    # Tool 6: Text Watermark & Auto-Move Position
    enable_text_watermark: bool = False
    text_watermark_text: Optional[str] = None
    text_watermark_position: str = "top_right"  # "top_right", "top_left", "bottom_right", "bottom_left"
    text_watermark_style: str = "shadow"        # "shadow", "pill", "box"
    text_watermark_font_size: int = 18
    text_watermark_opacity: float = 0.8
    text_watermark_color: str = "&H00FFFFFF"
    watermark_auto_move: bool = False            # Auto-move toggle for Text & Logo
    watermark_move_interval: int = 30            # seconds (15-120s)
    watermark_move_mode: str = "corner_rotate"   # "corner_rotate" or "ghost_flash"

    job_id: Optional[str] = None
    custom_output_filename: Optional[str] = None

    class Config:
        extra = "ignore"

class STTRequest(BaseModel):
    video_filename: Optional[str] = None
    model_size: str = "base"
    language: Optional[str] = "auto"
    engine: str = "faster-whisper"  # "faster-whisper" or "whisper"
    auto_translate_to_khmer: bool = True
    vad_filter: bool = False
    start_time: Optional[float] = None
    end_time: Optional[float] = None


class VocalSeparationRequest(BaseModel):
    video_filename: Optional[str] = None

class VideoConcatRequest(BaseModel):
    video_filenames: List[str]
    custom_output_filename: Optional[str] = None
    job_id: Optional[str] = None

    class Config:
        extra = "ignore"

class VideoSplitSegment(BaseModel):
    start_time: str
    end_time: str
    output_filename: Optional[str] = None

class VideoSplitRequest(BaseModel):
    video_filename: str
    segments: List[VideoSplitSegment]
    job_id: Optional[str] = None

    class Config:
        extra = "ignore"

class VideoSpeedRequest(BaseModel):
    video_filename: str
    video_file_path: Optional[str] = None
    speed: float = 1.0              # 0.25x - 4.0x
    keep_pitch: bool = True         # Preserve audio pitch while changing tempo
    use_amf_gpu: bool = True
    custom_output_filename: Optional[str] = None
    job_id: Optional[str] = None

    class Config:
        extra = "ignore"

class VideoMirrorRequest(BaseModel):
    video_filename: str
    video_file_path: Optional[str] = None
    mirror_horizontal: bool = True
    flip_vertical: bool = False
    rotate_angle: int = 0
    use_amf_gpu: bool = True
    custom_output_filename: Optional[str] = None
    job_id: Optional[str] = None

    class Config:
        extra = "ignore"


class OcrRoiBox(BaseModel):
    x: float = Field(5.0, description="Left coordinate in percentage (0-100)")
    y: float = Field(75.0, description="Top coordinate in percentage (0-100)")
    width: float = Field(90.0, description="Width in percentage (0-100)")
    height: float = Field(22.0, description="Height in percentage (0-100)")


class VideoHardsubOcrRequest(BaseModel):
    video_filename: str
    video_file_path: Optional[str] = None
    roi: OcrRoiBox = Field(default_factory=OcrRoiBox)
    start_time: Optional[float] = 0.0
    end_time: Optional[float] = None
    sample_fps: float = 2.0  # sample 2 frames per sec
    confidence_threshold: float = 0.45
    min_duration: float = 0.6  # min subtitle duration in seconds
    auto_translate_to_khmer: bool = True
    translation_provider: str = "google_free"  # "google_free" or "gemini"
    gemini_api_key: Optional[str] = None
    job_id: Optional[str] = None

    class Config:
        extra = "ignore"


class OcrPreviewFrameRequest(BaseModel):
    video_filename: str
    video_file_path: Optional[str] = None
    current_time: float = 0.0
    roi: OcrRoiBox = Field(default_factory=OcrRoiBox)

    class Config:
        extra = "ignore"




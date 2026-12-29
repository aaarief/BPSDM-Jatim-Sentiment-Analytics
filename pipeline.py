# BPSDM Jatim Data Science Project
import os
import re
import sys
import json
import time
import urllib.parse
import requests
import pandas as pd
import scrapetube

# -----------------------------------------------------------------------------
# CONFIGURATION
# -----------------------------------------------------------------------------
scrapetube.scrapetube.type_property_map["streams"] = "lockupViewModel"

CHANNEL_ID = "UCS9pHfAZEeelx1tYtDh_ZAg"
LIMIT_VIDEOS = 3
CSV_OUTPUT_PATH = "bpsdm_gemini_sentiment_results.csv"
SPREADSHEET_NAME = "BPSDM Jatim Live Chat Sentiments" # Target Google Sheet name

# -----------------------------------------------------------------------------
# DATA CLEANSING
# -----------------------------------------------------------------------------
def is_spam_attendance(text):
    text_clean = text.strip().lower()
    text_normalized = text_clean.replace('_', ' ').replace('-', ' ')
    
    if not text_normalized:
        return True
        
    greetings = [
        r'as+a+l+a+m+u+a+l+a+i+k+u+m',
        r'as+a+l+a+m+u\s*a+l+a+i+k+u+m',
        r'as+a+l+a+m\s*a+l+a+i+k+u+m',
        r'as+a+l+a+m+u\'*a+l+a+i+k+u+m',
        r'\baskum\b',
        r'w[a\']*l+a+i+k+u+m',
        r'w+a+[\'\s]*a+l+a+i+k+u+m',
        r'w+a+l+a+i+k+u+m\s*s+a+l+a+m',
        r'w+a+l+a+i+k+u+m+s+a+l+a+m',
        r'w+a+l+a+i+k+u+m+s+l+a+m',
        r'w+a+l+a+i+k+u+m+s+l+m',
        r'wa*laik*us*alam',
        r'shalom', r'om\s+swastiastu', r'namo\s+buddhaya', r'salam\s+kebajikan',
        r'^salam$', r'^salam\s+pancasila$', r'^salam\s+kenal$', r'\bsalam\s+kenal\b', r'\bwr\s*wb\b'
    ]
    for pattern in greetings:
        if re.search(pattern, text_normalized):
            return True
            
    nyimak_patterns = [
        r'\bnyimak[k]*\b', r'\bmenyimak\b', r'\bsimak\b', r'\bmenonton\b', r'\bnonton\b'
    ]
    for pattern in nyimak_patterns:
        if re.search(pattern, text_normalized):
            return True
    
    if re.search(r'\b(hadi+r+|hadr|hadl[ir]+|hadiroh|hadiro|hadirat|hafir)\b', text_normalized):
        short_spam_patterns = [
            r'^hadir$',
            r'^hadir+[ \.]*(pak|bu|bos|min|admin|dan menyimak|menyimak|dan mengikuti|mengikuti|selalu|ikut)?[\.]*$',
            r'^(siap|izin|ijin|saya|kami)\s+hadir',
            r'^hadir\s+(di|dari|prov|kab|kec|dinas|instansi|sd|smp|sma|smk|rs|rssa|puskesmas|upt|sekolah|badan|biro|setda|bpkad|dlh|rsud)',
            r'(dinas|instansi|badan|biro|setda|bpkad|dlh|rs|smk|smp|sd|rsud|kab|prov|kec|upt|puskesmas|sekolah|rs|rssa)\b.*\bhadir',
            r'\bhadir\b.*\b(dinas|instansi|badan|biro|setda|bpkad|dlh|rs|smk|smp|sd|rsud|kab|prov|kec|upt|puskesmas|sekolah|rs|rssa)\b'
        ]
        for pattern in short_spam_patterns:
            if re.search(pattern, text_normalized):
                return True
        if len(text_normalized) < 50:
            return True

    spam_keywords = [
        r'\bnip\b', r'\babsensi\b', r'\babsen\b', r'\bpresensi\b', r'\bdaftar\s+hadir\b', 
        r'\blink\s+(presensi|absen|daftar\s+hadir|sertifikat)\b',
        r'\bnama\s*:', r'\bnip\s*:', r'\binstansi\s*:', r'\bunit\s*kerja\s*:', r'\bjabatan\s*:'
    ]
    for pattern in spam_keywords:
        if re.search(pattern, text_normalized):
            return True
            
    if re.search(r'\b\d{9,18}\b', text_normalized):
        return True
        
    return False

# -----------------------------------------------------------------------------
# GEMINI DYNAMIC MODEL DISCOVERY & CLASSIFIER
# -----------------------------------------------------------------------------
SENTIMENT_LABELS = [
    "Positive",
    "Negative",
    "Neutral - Discussion",
    "Attendance / Greeting",
]

EXCLUDED_MODEL_TOKENS = (
    "tts", "image", "audio", "live", "video", "veo", "imagen",
    "embedding", "aqa", "robotics", "computer-use", "customtools",
    "deep-research", "thinking", "preview", "exp", "learnlm",
    "nano-banana", "gemma",
)

DEPRECATED_MODEL_PREFIXES = (
    "gemini-1.0-", "gemini-1.5-", "gemini-2.0-",
)

DEFAULT_FALLBACK_MODELS = [
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
]

VERSIONED_FLASH_RE = re.compile(r"^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$")


def _model_priority(model_id):
    """
    Score candidate text Flash models so newer stable generations and official
    rolling aliases rank ahead of deprecated ones.
    """
    if model_id == "gemini-flash-latest":
        return (2, 0, 0, 1)
    if model_id == "gemini-flash-lite-latest":
        return (2, 0, 0, 0)

    match = VERSIONED_FLASH_RE.match(model_id)
    if not match:
        return None

    version_parts = match.group(1).split(".")
    major = int(version_parts[0])
    minor = int(version_parts[1]) if len(version_parts) > 1 else 0
    is_lite = bool(match.group(2))

    if major >= 3:
        tier = 3
    elif (major, minor) == (2, 5):
        # gemini-2.5-flash is deprecated/auto-rerouted; use only after 3.x / latest
        tier = 1
    else:
        return None

    return (tier, major, minor, 0 if is_lite else 1)


def get_available_flash_models(api_key):
    """
    Returns an ordered list of usable text Flash models for generateContent.
    Honors optional GEMINI_MODEL env override while keeping fallbacks.
    """
    candidates = []
    override_model = os.environ.get("GEMINI_MODEL", "").strip()
    if override_model:
        candidates.append(override_model)

    url = "https://generativelanguage.googleapis.com/v1beta/models"
    headers = {"X-goog-api-key": api_key}
    discovered = []

    try:
        response = requests.get(url, headers=headers, timeout=15)
        if response.status_code == 200:
            models_list = response.json().get("models", [])
            for m in models_list:
                name = m.get("name", "")
                methods = m.get("supportedGenerationMethods", [])
                if "generateContent" not in methods:
                    continue
                model_id = name.split("/")[-1].lower().strip()
                if "flash" not in model_id:
                    continue
                if any(model_id.startswith(prefix) for prefix in DEPRECATED_MODEL_PREFIXES):
                    continue
                if any(token in model_id for token in EXCLUDED_MODEL_TOKENS):
                    continue
                score = _model_priority(model_id)
                if score is not None:
                    discovered.append((score, model_id))
        else:
            print(f"[Gemini Warning] Model discovery returned HTTP {response.status_code}.")
    except Exception as e:
        print(f"[Gemini Warning] Model discovery failed: {str(e).replace(api_key, '***')}")

    discovered.sort(key=lambda item: item[0], reverse=True)
    for _, model_id in discovered:
        if model_id not in candidates:
            candidates.append(model_id)

    if not discovered:
        for fallback in DEFAULT_FALLBACK_MODELS:
            if fallback not in candidates:
                candidates.append(fallback)

    return candidates


def get_available_flash_model(api_key):
    return get_available_flash_models(api_key)[0]


def _extract_candidate_text(res_json):
    candidates = res_json.get("candidates") or []
    if not candidates:
        raise ValueError(f"No candidates in Gemini response: {res_json.get('promptFeedback', 'empty')}")
    parts = (candidates[0].get("content") or {}).get("parts") or []
    text_parts = [
        p["text"] for p in parts
        if isinstance(p, dict) and not p.get("thought") and isinstance(p.get("text"), str)
    ]
    if not text_parts:
        text_parts = [p["text"] for p in parts if isinstance(p, dict) and isinstance(p.get("text"), str)]
    if not text_parts:
        raise ValueError("Gemini response contained no text parts.")
    text = "\n".join(text_parts).strip()
    fence_match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, re.DOTALL | re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()
    return text


def _parse_sentiment_results(raw_text, expected_count):
    parsed = json.loads(raw_text)
    if isinstance(parsed, dict):
        for val in parsed.values():
            if isinstance(val, list):
                parsed = val
                break
    if not isinstance(parsed, list):
        raise ValueError(f"Expected JSON array from Gemini, got {type(parsed).__name__}")

    sentiment_map = {}
    for item in parsed:
        if not isinstance(item, dict) or "id" not in item or "sentiment" not in item:
            continue
        try:
            item_id = int(item["id"])
        except (TypeError, ValueError):
            continue
        sentiment_map[item_id] = item["sentiment"]

    if not sentiment_map:
        raise ValueError("Gemini returned an empty or malformed sentiment list.")

    if len(sentiment_map) < expected_count:
        print(f"    [Gemini Warning] Received {len(sentiment_map)}/{expected_count} classified items in batch.")

    labels = []
    for idx in range(expected_count):
        raw_label = sentiment_map.get(idx, "Neutral - Discussion")
        if not isinstance(raw_label, str):
            raw_label = "Neutral - Discussion"

        norm = raw_label.lower().strip()
        if "positive" in norm:
            label = "Positive"
        elif "negative" in norm:
            label = "Negative"
        elif "attendance" in norm or "greeting" in norm:
            label = "Attendance / Greeting"
        else:
            label = "Neutral - Discussion"
        labels.append(label)
    return labels


def _get_retry_wait(response, default_wait):
    retry_after = response.headers.get("Retry-After")
    if retry_after:
        try:
            return min(max(float(retry_after), 1.0), 60.0)
        except ValueError:
            pass
    return min(default_wait, 60.0)


def analyze_sentiment_gemini_batch(messages, api_key, model_candidates):
    """
    Classifies a batch of messages using the first working model in
    model_candidates. Returns (labels, used_model) on success, or (None, None)
    if every candidate model fails.
    """
    if not messages:
        return [], None

    if isinstance(model_candidates, str):
        model_candidates = [model_candidates]

    batch_data = [{"id": idx, "message": msg} for idx, msg in enumerate(messages)]

    prompt = f"""
    You are an expert Indonesian sentiment analysis model.
    Classify the sentiment of the following list of YouTube live chat comments into one of these four categories: "Positive", "Negative", "Neutral - Discussion", or "Attendance / Greeting".

    Guidelines:
    - "Positive": Praise or appreciation for the event, speaker, host, or webinar contents.
    - "Negative": Technical issues (e.g., sound/audio cuts, lag, bad stream quality, registration link error, certificate issues) or critical feedback/complaints.
    - "Neutral - Discussion": Valid questions, opinions, discussions, or neutral statements regarding the webinar topic or material.
    - "Attendance / Greeting": Names, institutions, attendance check-ins (e.g., "hadir", "hadir pak", "siap menyimak", "ikut memantau", "nyimak"), or formal/informal greetings (e.g., "selamat pagi", "assalamualaikum", "halo"), including common Indonesian typos/variations.

    Input data:
    {json.dumps(batch_data, ensure_ascii=False)}

    Response Format:
    Return your response strictly as a JSON array of objects matching the input IDs. Example:
    [
      {{"id": 0, "sentiment": "Attendance / Greeting"}},
      {{"id": 1, "sentiment": "Positive"}},
      {{"id": 2, "sentiment": "Negative"}},
      {{"id": 3, "sentiment": "Neutral - Discussion"}}
    ]
    Do not add any markdown, code blocks (e.g. ```json), or preamble outside the JSON array.
    """

    headers = {
        "Content-Type": "application/json",
        "X-goog-api-key": api_key,
    }

    response_schema = {
        "type": "ARRAY",
        "items": {
            "type": "OBJECT",
            "properties": {
                "id": {"type": "INTEGER"},
                "sentiment": {
                    "type": "STRING",
                    "enum": SENTIMENT_LABELS,
                },
            },
            "required": ["id", "sentiment"],
        },
    }

    max_retries = 4
    backoff_factor = 5.0

    for model_name in list(model_candidates):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        use_schema = True

        for attempt in range(max_retries):
            generation_config = {"responseMimeType": "application/json"}
            if use_schema:
                generation_config["responseSchema"] = response_schema

            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": generation_config,
            }

            try:
                response = requests.post(url, json=payload, headers=headers, timeout=60)
                err_body = response.text.replace(api_key, "***") if response.status_code != 200 else ""

                if response.status_code == 429:
                    wait_time = _get_retry_wait(response, backoff_factor * (2 ** attempt))
                    print(f"    [Gemini Rate Limit] {model_name} returned 429. Retrying in {wait_time:.0f}s (Attempt {attempt+1}/{max_retries})...")
                    time.sleep(wait_time)
                    continue

                if response.status_code in (401, 403):
                    print(f"    [Gemini Auth Error] {model_name} returned {response.status_code}: {err_body[:300]}")
                    if response.status_code == 401 or "API_KEY_INVALID" in err_body:
                        return None, None
                    if model_name in model_candidates:
                        model_candidates.remove(model_name)
                    break

                if response.status_code == 404:
                    print(f"    [Gemini Warning] Model '{model_name}' unavailable (404). Trying next model...")
                    if model_name in model_candidates:
                        model_candidates.remove(model_name)
                    break

                if response.status_code == 400:
                    if "API_KEY_INVALID" in err_body:
                        print(f"    [Gemini Auth Error] Invalid API key: {err_body[:300]}")
                        return None, None
                    if use_schema and ("responseSchema" in err_body or "response_schema" in err_body):
                        print(f"    [Gemini Info] Retrying '{model_name}' without responseSchema...")
                        use_schema = False
                        continue
                    print(f"    [Gemini Warning] Model '{model_name}' rejected request (400): {err_body[:300]}. Trying next model...")
                    if model_name in model_candidates:
                        model_candidates.remove(model_name)
                    break

                if response.status_code != 200:
                    print(f"    [Gemini Error] {model_name} failed with status {response.status_code}: {err_body[:300]}")
                    if response.status_code in (500, 503, 504):
                        wait_time = _get_retry_wait(response, backoff_factor * (2 ** attempt))
                        time.sleep(wait_time)
                        continue
                    if model_name in model_candidates:
                        model_candidates.remove(model_name)
                    break

                res_json = response.json()
                candidate_text = _extract_candidate_text(res_json)
                labels = _parse_sentiment_results(candidate_text, len(messages))
                # Promote the working model to the front for subsequent batches
                if model_name in model_candidates and model_candidates[0] != model_name:
                    model_candidates.remove(model_name)
                    model_candidates.insert(0, model_name)
                return labels, model_name

            except (requests.exceptions.RequestException, json.JSONDecodeError, KeyError, IndexError, ValueError) as e:
                safe_err = str(e).replace(api_key, "***")
                print(f"    [Gemini Exception] {model_name} error on attempt {attempt+1}/{max_retries}: {safe_err}")
                if attempt < max_retries - 1:
                    wait_time = min(backoff_factor * (2 ** attempt), 60.0)
                    time.sleep(wait_time)

        print(f"    [Gemini Warning] Exhausted retries for model '{model_name}'.")

    return None, None

# -----------------------------------------------------------------------------
# YOUTUBE SCRAPING CORE
# -----------------------------------------------------------------------------
def fetch_video_metadata(video_id):
    url = f"https://www.youtube.com/watch?v={video_id}"
    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    })
    session.cookies.set("CONSENT", "YES+cb", domain=".youtube.com")
    
    response = session.get(url, timeout=15)
    if response.status_code != 200:
        raise Exception(f"HTTP Error {response.status_code}")
        
    html = response.text
    
    def extract_json(regex_pattern):
        match = re.search(regex_pattern, html)
        return json.loads(match.group(1)) if match else None

    ytcfg_json = extract_json(r'ytcfg\.set\(({.+?})\);')
    yt_initial_data = extract_json(r'(?:window\s*\[\s*["\']ytInitialData["\']\s*\]|ytInitialData)\s*=\s*({.+?})\s*;')
    
    if not ytcfg_json or not yt_initial_data:
        raise Exception("Failed to parse page keys")
        
    api_key = ytcfg_json.get("INNERTUBE_API_KEY")
    context = ytcfg_json.get("INNERTUBE_CONTEXT")
    
    try:
        conversation_bar = yt_initial_data['contents']['twoColumnWatchNextResults']['conversationBar']
        live_chat_renderer = conversation_bar['liveChatRenderer']
        continuation_token = live_chat_renderer['continuations'][0]['reloadContinuationData']['continuation']
    except KeyError:
        continuation_token = None
        
    return session, api_key, context, continuation_token

def download_chat_replay(video_id):
    try:
        session, api_key, context, token = fetch_video_metadata(video_id)
    except Exception:
        return []
        
    if not token:
        return []
        
    session.headers.update({
        "Content-Type": "application/json",
        "Referer": f"https://www.youtube.com/live_chat_replay?continuation={token}"
    })
    
    messages = []
    while token:
        api_url = f"https://www.youtube.com/youtubei/v1/live_chat/get_live_chat_replay?key={api_key}"
        payload = {"context": context, "continuation": urllib.parse.unquote(token)}
        
        response = session.post(api_url, json=payload, timeout=15)
        if response.status_code != 200:
            break
            
        res_json = response.json()
        continuation_contents = res_json.get("continuationContents", {})
        live_chat_continuation = continuation_contents.get("liveChatContinuation", {})
        actions = live_chat_continuation.get("actions", [])
        
        if not actions:
            break
            
        for action in actions:
            replay_action = action.get("replayChatItemAction", {})
            inner_actions = replay_action.get("actions", [])
            for inner_action in inner_actions:
                item = inner_action.get("addChatItemAction", {}).get("item", {})
                text_renderer = item.get("liveChatTextMessageRenderer", {})
                if text_renderer:
                    author = text_renderer.get("authorName", {}).get("simpleText", "Unknown")
                    message_runs = text_renderer.get("message", {}).get("runs", [])
                    message_content = "".join([run.get("text", "") for run in message_runs])
                    time_offset = replay_action.get("videoOffsetTimeMsec")
                    try:
                        time_seconds = int(round(float(time_offset) / 1000)) if time_offset else 0
                    except ValueError:
                        time_seconds = 0
                        
                    messages.append({
                        "Author": author,
                        "Message": message_content,
                        "Time Offset (Seconds)": time_seconds
                    })
                    
        continuations = live_chat_continuation.get("continuations", [])
        if continuations:
            con_data = continuations[0].get("liveChatReplayContinuationData") or continuations[0].get("reloadContinuationData")
            token = con_data.get("continuation") if con_data else None
        else:
            token = None
            
        time.sleep(0.5)
        
    return messages

# -----------------------------------------------------------------------------
# GOOGLE SHEETS CLOUD INTEGRATION
# -----------------------------------------------------------------------------
def update_google_sheet(df, spreadsheet_name):
    creds_json = os.environ.get("GOOGLE_SHEETS_CREDENTIALS")
    if not creds_json:
        print("[Sheet Warning] GOOGLE_SHEETS_CREDENTIALS not set. Skipping sheet upload.")
        return False
        
    import gspread
    from google.oauth2.service_account import Credentials
    
    # Parse Credentials JSON
    creds_dict = json.loads(creds_json)
    scopes = ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive']
    creds = Credentials.from_service_account_info(creds_dict, scopes=scopes)
    
    max_retries = 3
    for attempt in range(max_retries):
        try:
            client = gspread.authorize(creds)
            
            # Open / Create spreadsheet
            try:
                sh = client.open(spreadsheet_name)
            except gspread.exceptions.SpreadsheetNotFound:
                print(f"[Sheet Info] Sheet '{spreadsheet_name}' not found. Creating it...")
                sh = client.create(spreadsheet_name)
                print(f"[Sheet Warning] Created new sheet. You must share it with your personal email address from the Google Drive UI to see it.")
                
            # Get first worksheet
            worksheet = sh.get_worksheet(0)
            worksheet.clear()
            
            # Format the df headers and values
            data = [df.columns.values.tolist()] + df.values.tolist()
            try:
                worksheet.update(values=data, range_name='A1')
            except TypeError:
                worksheet.update('A1', data)
            print(f"[Sheet Info] Successfully wrote {len(df)} rows to Google Sheet: {spreadsheet_name}")
            return True
        except Exception as e:
            print(f"[Sheet Warning] Attempt {attempt+1}/{max_retries} failed to update Google Sheet: {e}")
            if attempt < max_retries - 1:
                time.sleep(5.0)
            else:
                print(f"[Sheet Error] Failed to update Google Sheet after {max_retries} attempts.")
                return False

# -----------------------------------------------------------------------------
# PIPELINE EXECUTION
# -----------------------------------------------------------------------------
def main():
    print("Starting Thursday ETL Pipeline...")
    
    gemini_key = os.environ.get("GEMINI_API_KEY")
    if not gemini_key:
        print("ERROR: GEMINI_API_KEY environment variable is required.")
        sys.exit(1)
        
    print("1. Discovering available Gemini Flash models...")
    model_candidates = get_available_flash_models(gemini_key)
    print(f"Candidate models (in priority order): {model_candidates}")
    
    print("2. Fetching recent videos...")
    video_details = []
    try:
        videos = scrapetube.get_channel(channel_id=CHANNEL_ID, content_type="streams")
        for v in videos:
            video_id = v.get("contentId")
            title = v.get("metadata", {}).get("lockupMetadataViewModel", {}).get("title", {}).get("content", "Unknown Title")
            
            # Filter specifically for "ASN Belajar" streams
            if "asn belajar" in title.lower():
                video_details.append({"id": video_id, "title": title})
                print(f"   Found matching stream: {title} ({video_id})")
                
            if len(video_details) >= LIMIT_VIDEOS:
                break
    except Exception as e:
        print(f"Error fetching channel stream: {e}")
        return
        
    all_chats = []
    print(f"3. Processing chats for {len(video_details)} videos...")
    for video in video_details:
        print(f"   Downloading: {video['title']} ({video['id']})")
        chats = download_chat_replay(video["id"])
        
        for chat in chats:
            if is_spam_attendance(chat["Message"]):
                continue
            all_chats.append({
                "Waktu": chat["Time Offset (Seconds)"],
                "Username": chat["Author"],
                "Pesan": chat["Message"],
                "Video ID": video["id"],
                "Video Title": video["title"]
            })
            
    if not all_chats:
        print("No valid chats extracted.")
        return
        
    df = pd.DataFrame(all_chats)
    df = df.dropna(subset=['Pesan'])
    df = df[df['Pesan'].str.strip() != '']
    df = df.drop_duplicates(subset=['Username', 'Pesan']).copy()
    
    print(f"4. Running sentiment analysis on {len(df)} comments...")
    comments = df["Pesan"].tolist()
    sentiments = []
    batch_size = 50
    failed_batches = 0
    total_batches = (len(comments) + batch_size - 1) // batch_size
    used_models = set()
    
    for i in range(0, len(comments), batch_size):
        batch_num = i // batch_size + 1
        batch = comments[i:i+batch_size]
        print(f"   Processing batch {batch_num}/{total_batches} ({len(batch)} items)...")
        batch_sentiments, used_model = analyze_sentiment_gemini_batch(batch, gemini_key, model_candidates)
        if batch_sentiments is None:
            failed_batches += 1
            print(f"   [ERROR] Batch {batch_num}/{total_batches} failed across all candidate models.")
            sentiments.extend(["Neutral - Discussion"] * len(batch))
        else:
            used_models.add(used_model)
            print(f"   Batch {batch_num}/{total_batches} classified using '{used_model}'.")
            sentiments.extend(batch_sentiments)
        time.sleep(4.0)

    if failed_batches > 0:
        print(
            f"ERROR: {failed_batches}/{total_batches} sentiment batches failed. "
            f"Aborting without overwriting '{CSV_OUTPUT_PATH}' or Google Sheets."
        )
        sys.exit(1)

    df["Sentiment"] = sentiments
    print(f"Sentiment classification completed using model(s): {sorted(used_models)}")
    print("Sentiment breakdown:")
    print(df["Sentiment"].value_counts().to_string())
    
    # Save a backup local CSV
    df.to_csv(CSV_OUTPUT_PATH, index=False)
    print(f"5. Backup CSV saved to: {CSV_OUTPUT_PATH}")
    
    # Upload/overwrite Google Sheet
    update_google_sheet(df, SPREADSHEET_NAME)
    print("ETL Pipeline completed successfully.")

if __name__ == "__main__":
    main()

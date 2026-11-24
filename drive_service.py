import os
import io
import datetime
from typing import Dict, Any, Optional

SCOPES = ['https://www.googleapis.com/auth/drive.file']
FOLDER_NAME = "Professore Vocale AI - Appunti"

class GoogleDriveManager:
    def __init__(self, credentials_path: str = "credentials.json", token_path: str = "token.json"):
        self.credentials_path = credentials_path
        self.token_path = token_path
        self.local_backup_dir = "saved_notes"
        os.makedirs(self.local_backup_dir, exist_ok=True)

    def has_credentials(self) -> bool:
        return os.path.exists(self.credentials_path)

    def has_token(self) -> bool:
        return os.path.exists(self.token_path)

    def is_configured(self) -> bool:
        """Verifica se i file di credenziali o token esistono."""
        return self.has_token() or self.has_credentials()

    def save_credentials_file(self, content_bytes: bytes) -> bool:
        with open(self.credentials_path, "wb") as f:
            f.write(content_bytes)
        return True

    def authenticate_interactive(self) -> Dict[str, Any]:
        """Avvia il flusso di login OAuth per Google Drive nel browser."""
        if not os.path.exists(self.credentials_path):
            raise FileNotFoundError("Prima di collegare Google Drive devi caricare il file 'credentials.json'.")
        
        from google_auth_oauthlib.flow import InstalledAppFlow
        flow = InstalledAppFlow.from_client_secrets_file(self.credentials_path, SCOPES)
        creds = flow.run_local_server(port=0)
        with open(self.token_path, 'w') as token_file:
            token_file.write(creds.to_json())
        return {"status": "authenticated", "message": "Google Drive collegato con successo!"}


    def _get_service(self):
        from google.oauth2.credentials import Credentials
        from google_auth_oauthlib.flow import InstalledAppFlow
        from google.auth.transport.requests import Request
        from googleapiclient.discovery import build

        creds = None
        if os.path.exists(self.token_path):
            try:
                creds = Credentials.from_authorized_user_file(self.token_path, SCOPES)
            except Exception as e:
                print(f"Errore lettura token.json: {e}")

        if not creds or not creds.valid:
            if creds and creds.expired and creds.refresh_token:
                creds.refresh(Request())
            else:
                if not os.path.exists(self.credentials_path):
                    raise FileNotFoundError(
                        f"File '{self.credentials_path}' non trovato. "
                        "Scarica le credenziali OAuth da Google Cloud Console per abilitare l'upload automatico."
                    )
                flow = InstalledAppFlow.from_client_secrets_file(self.credentials_path, SCOPES)
                creds = flow.run_local_server(port=0)
            
            with open(self.token_path, 'w') as token_file:
                token_file.write(creds.to_json())

        return build('drive', 'v3', credentials=creds)

    def _get_or_create_folder(self, service) -> str:
        """Cerca o crea la cartella dedicata sul Google Drive dell'utente."""
        query = f"name = '{FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
        results = service.files().list(q=query, spaces='drive', fields='files(id, name)').execute()
        files = results.get('files', [])

        if files:
            return files[0]['id']

        folder_metadata = {
            'name': FOLDER_NAME,
            'mimeType': 'application/vnd.google-apps.folder'
        }
        folder = service.files().create(body=folder_metadata, fields='id').execute()
        return folder.get('id')

    def save_note(self, subject: str, content: str) -> Dict[str, Any]:
        """Salva la scheda di studio su Google Drive (o in fallback locale)."""
        timestamp = datetime.datetime.now().strftime("%Y-%m-%d_%H-%M")
        safe_subject = "".join([c if c.isalnum() or c in " -_" else "_" for c in subject]).strip()
        filename = f"Scheda_{safe_subject}_{timestamp}.md"

        # Salva sempre una copia di backup locale
        local_path = os.path.join(self.local_backup_dir, filename)
        with open(local_path, "w", encoding="utf-8") as f:
            f.write(content)

        # Se Google Drive non è configurato, restituisci subito il backup locale
        if not self.is_configured():
            return {
                "status": "local_saved",
                "destination": "Backup Locale (cartella saved_notes)",
                "filename": filename,
                "local_path": local_path,
                "message": "Salvato localmente. Per sincronizzare su Google Drive inserisci credentials.json nella root del progetto."
            }

        try:
            from googleapiclient.http import MediaIoBaseUpload
            service = self._get_service()
            folder_id = self._get_or_create_folder(service)

            file_metadata = {
                'name': filename.replace('.md', ''),
                'parents': [folder_id],
                # Converti automaticamente in Google Docs nativo per leggerlo e modificarlo comodamente da Drive
                'mimeType': 'application/vnd.google-apps.document'
            }

            media = MediaIoBaseUpload(
                io.BytesIO(content.encode('utf-8')),
                mimetype='text/plain',
                resumable=True
            )

            uploaded_file = service.files().create(
                body=file_metadata,
                media_body=media,
                fields='id, name, webViewLink'
            ).execute()

            return {
                "status": "success",
                "destination": "Google Drive",
                "filename": uploaded_file.get('name'),
                "file_id": uploaded_file.get('id'),
                "url": uploaded_file.get('webViewLink'),
                "local_path": local_path,
                "message": f"Salvato con successo su Google Drive nella cartella '{FOLDER_NAME}'!"
            }

        except Exception as e:
            return {
                "status": "local_fallback",
                "destination": "Backup Locale",
                "filename": filename,
                "local_path": local_path,
                "error": str(e),
                "message": f"Errore caricamento su Google Drive ({str(e)}). Salvato localmente in {local_path}."
            }

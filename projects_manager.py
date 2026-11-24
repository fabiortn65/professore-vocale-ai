import os
import json
import uuid
import datetime
from typing import List, Dict, Any, Optional

PROJECTS_DIR = os.path.join(os.path.dirname(__file__), "projects")
os.makedirs(PROJECTS_DIR, exist_ok=True)

class ProjectManager:
    @staticmethod
    def list_projects() -> List[Dict[str, Any]]:
        projects = []
        for fname in os.listdir(PROJECTS_DIR):
            if fname.endswith(".json"):
                fpath = os.path.join(PROJECTS_DIR, fname)
                try:
                    with open(fpath, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        projects.append({
                            "id": data.get("id", fname[:-5]),
                            "name": data.get("name", "Progetto senza nome"),
                            "subject": data.get("subject", "Generale"),
                            "created_at": data.get("created_at", ""),
                            "updated_at": data.get("updated_at", ""),
                            "files_count": len(data.get("files", [])),
                            "messages_count": len(data.get("messages", [])),
                        })
                except Exception as e:
                    print(f"Errore lettura progetto {fname}: {e}")
        
        # Ordina per data di aggiornamento decrescente
        projects.sort(key=lambda x: x.get("updated_at", ""), reverse=True)
        return projects

    @staticmethod
    def get_project(project_id: str) -> Optional[Dict[str, Any]]:
        fpath = os.path.join(PROJECTS_DIR, f"{project_id}.json")
        if not os.path.exists(fpath):
            return None
        with open(fpath, "r", encoding="utf-8") as f:
            return json.load(f)

    @staticmethod
    def save_project(project_data: Dict[str, Any]) -> Dict[str, Any]:
        project_id = project_data.get("id")
        now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        
        if not project_id:
            project_id = str(uuid.uuid4())[:8]
            project_data["id"] = project_id
            project_data["created_at"] = now_str
        
        project_data["updated_at"] = now_str
        
        fpath = os.path.join(PROJECTS_DIR, f"{project_id}.json")
        with open(fpath, "w", encoding="utf-8") as f:
            json.dump(project_data, f, ensure_ascii=False, indent=2)
            
        return project_data

    @staticmethod
    def delete_project(project_id: str) -> bool:
        fpath = os.path.join(PROJECTS_DIR, f"{project_id}.json")
        if os.path.exists(fpath):
            os.remove(fpath)
            return True
        return False

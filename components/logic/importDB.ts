import axios from "axios";

export const importDB = async () => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".db";
  
  input.onchange = async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await axios.post("/get/import", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      
      if (response.status === 200) {
        alert("Database imported successfully!");
        // Reload the page to reflect changes
        window.location.reload();
      }
    } catch (error) {
      console.error("Error importing database:", error);
      alert("Failed to import database. Please try again.");
    }
  };

  input.click();
}; 
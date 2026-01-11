package deepl

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
)

type Service struct {
	apiKey  string
	baseURL string
}

func NewService() *Service {
	return &Service{
		apiKey:  os.Getenv("DEEPL_API_KEY"),
		baseURL: "https://api-free.deepl.com/v2",
	}
}

type TranslateRequest struct {
	Text       string `json:"text"`
	SourceLang string `json:"source_lang"` // "JA" or "EN"
	TargetLang string `json:"target_lang"` // "JA" or "EN"
}

type TranslateResponse struct {
	Text         string `json:"text"`
	DetectedLang string `json:"detected_lang,omitempty"`
}

type deeplResponse struct {
	Translations []struct {
		DetectedSourceLanguage string `json:"detected_source_language"`
		Text                   string `json:"text"`
	} `json:"translations"`
}

// Translate translates text using DeepL API
func (s *Service) Translate(w http.ResponseWriter, r *http.Request) {
	var req TranslateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// Validate inputs
	if req.Text == "" {
		http.Error(w, "Text is required", http.StatusBadRequest)
		return
	}

	if req.TargetLang == "" {
		http.Error(w, "Target language is required", http.StatusBadRequest)
		return
	}

	// Call DeepL API
	translated, detectedLang, err := s.translateText(req.Text, req.SourceLang, req.TargetLang)
	if err != nil {
		http.Error(w, fmt.Sprintf("Translation failed: %v", err), http.StatusInternalServerError)
		return
	}

	// Return response
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(TranslateResponse{
		Text:         translated,
		DetectedLang: detectedLang,
	})
}

// translateText performs the actual DeepL API call
func (s *Service) translateText(text, sourceLang, targetLang string) (string, string, error) {
	// Prepare request body
	data := map[string]interface{}{
		"text":        []string{text},
		"target_lang": targetLang,
	}

	if sourceLang != "" {
		data["source_lang"] = sourceLang
	}

	jsonData, err := json.Marshal(data)
	if err != nil {
		return "", "", err
	}

	// Create HTTP request
	req, err := http.NewRequest("POST", s.baseURL+"/translate", bytes.NewBuffer(jsonData))
	if err != nil {
		return "", "", err
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "DeepL-Auth-Key "+s.apiKey)

	// Send request
	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()

	// Check status code
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return "", "", fmt.Errorf("DeepL API error (status %d): %s", resp.StatusCode, string(body))
	}

	// Parse response
	var deeplResp deeplResponse
	if err := json.NewDecoder(resp.Body).Decode(&deeplResp); err != nil {
		return "", "", err
	}

	if len(deeplResp.Translations) == 0 {
		return "", "", fmt.Errorf("no translations returned")
	}

	translation := deeplResp.Translations[0]
	return translation.Text, translation.DetectedSourceLanguage, nil
}

// TranslateMessage is a helper function to translate messages for the chat system
// This would be called by a background worker to update message translations in Convex
func (s *Service) TranslateMessage(text, sourceLang, targetLang string) (string, error) {
	translated, _, err := s.translateText(text, sourceLang, targetLang)
	return translated, err
}

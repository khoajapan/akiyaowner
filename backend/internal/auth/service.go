package auth

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type Service struct {
	lineChannelID     string
	lineChannelSecret string
	lineCallbackURL   string
	jwtSecret         []byte
	jwtExpiry         time.Duration
	frontendURL       string
	convexClient      ConvexClient
}

// ConvexClient interface for Convex operations
type ConvexClient interface {
	CreateOwner(lineID, displayName, email, pictureURL string) (string, error)
	GetUserByLineID(lineID string) (json.RawMessage, error)
	CreateBuyer(email, stripeCustomerID, language string) (string, error)
	GetUserByEmail(email string) (json.RawMessage, error)
}

func NewService(convexClient ConvexClient) *Service {
	expiryHours := 168 // 7 days default
	return &Service{
		lineChannelID:     os.Getenv("LINE_CHANNEL_ID"),
		lineChannelSecret: os.Getenv("LINE_CHANNEL_SECRET"),
		lineCallbackURL:   os.Getenv("LINE_CALLBACK_URL"),
		jwtSecret:         []byte(os.Getenv("JWT_SECRET")),
		jwtExpiry:         time.Duration(expiryHours) * time.Hour,
		frontendURL:       os.Getenv("FRONTEND_URL"),
		convexClient:      convexClient,
	}
}

type Claims struct {
	UserID string `json:"user_id"`
	Role   string `json:"role"`
	jwt.RegisteredClaims
}

// GenerateJWT creates a new JWT token for a user
func (s *Service) GenerateJWT(userID, role string) (string, error) {
	claims := Claims{
		UserID: userID,
		Role:   role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(s.jwtExpiry)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(s.jwtSecret)
}

// ValidateJWT validates a JWT token and returns the claims
func (s *Service) ValidateJWT(tokenString string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return s.jwtSecret, nil
	})

	if err != nil {
		return nil, err
	}

	if claims, ok := token.Claims.(*Claims); ok && token.Valid {
		return claims, nil
	}

	return nil, fmt.Errorf("invalid token")
}

// HandleLINELogin initiates LINE OAuth flow
func (s *Service) HandleLINELogin(w http.ResponseWriter, r *http.Request) {
	state := generateRandomState() // TODO: Store state in session/redis

	authURL := fmt.Sprintf(
		"https://access.line.me/oauth2/v2.1/authorize?response_type=code&client_id=%s&redirect_uri=%s&state=%s&scope=profile%%20openid%%20email",
		s.lineChannelID,
		s.lineCallbackURL,
		state,
	)

	http.Redirect(w, r, authURL, http.StatusTemporaryRedirect)
}

// HandleLINECallback processes LINE OAuth callback
func (s *Service) HandleLINECallback(w http.ResponseWriter, r *http.Request) {
	code := r.URL.Query().Get("code")
	_ = r.URL.Query().Get("state") // state - TODO: Validate state

	// TODO: Validate state

	if code == "" {
		http.Error(w, "Missing authorization code", http.StatusBadRequest)
		return
	}

	// Exchange code for access token
	tokenResp, err := s.exchangeLINECode(code)
	if err != nil {
		fmt.Printf("Failed to exchange code: %v\n", err)
		http.Error(w, "Failed to exchange code", http.StatusInternalServerError)
		return
	}

	// Get LINE user profile
	profile, err := s.getLINEProfile(tokenResp.AccessToken)
	if err != nil {
		fmt.Printf("Failed to get profile: %v\n", err)
		http.Error(w, "Failed to get profile", http.StatusInternalServerError)
		return
	}

	// Check if user exists or create new owner
	var userID string
	var role string

	existingUser, err := s.convexClient.GetUserByLineID(profile.UserID)
	if err != nil || existingUser == nil {
		// Create new owner
		userID, err = s.convexClient.CreateOwner(
			profile.UserID,
			profile.DisplayName,
			profile.Email,
			profile.PictureURL,
		)
		if err != nil {
			fmt.Printf("Failed to create owner: %v\n", err)
			http.Error(w, "Failed to create user", http.StatusInternalServerError)
			return
		}
		role = "owner"
	} else {
		// User exists, extract ID and role
		var user struct {
			ID   string `json:"_id"`
			Role string `json:"role"`
		}
		if err := json.Unmarshal(existingUser, &user); err != nil {
			http.Error(w, "Failed to parse user data", http.StatusInternalServerError)
			return
		}
		userID = user.ID
		role = user.Role
	}

	// Generate JWT token
	token, err := s.GenerateJWT(userID, role)
	if err != nil {
		http.Error(w, "Failed to generate token", http.StatusInternalServerError)
		return
	}

	// Set httpOnly cookie
	http.SetCookie(w, &http.Cookie{
		Name:     "auth_token",
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   os.Getenv("ENVIRONMENT") == "production",
		SameSite: http.SameSiteStrictMode,
		MaxAge:   7 * 24 * 60 * 60, // 7 days
	})

	// Redirect to frontend dashboard
	redirectURL := fmt.Sprintf("%s/owner/dashboard", s.frontendURL)
	http.Redirect(w, r, redirectURL, http.StatusTemporaryRedirect)
}

// SendMagicLink sends an email magic link for buyer authentication
func (s *Service) SendMagicLink(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email string `json:"email"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// TODO: Generate magic link token
	// TODO: Send email via Resend/SES
	// TODO: Store token in Convex with expiry

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "success",
		"message": "Magic link sent to your email",
	})
}

// VerifyMagicLink verifies email magic link token
func (s *Service) VerifyMagicLink(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Token string `json:"token"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// TODO: Validate token from Convex
	// TODO: Create/update buyer in Convex
	// TODO: Generate JWT
	// TODO: Set httpOnly cookie

	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]string{
		"status": "success",
	})
}

// RefreshToken refreshes an expired JWT token
func (s *Service) RefreshToken(w http.ResponseWriter, r *http.Request) {
	// TODO: Implement token refresh logic
	w.WriteHeader(http.StatusNotImplemented)
}

// GetCurrentUser returns the current authenticated user
func (s *Service) GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	// TODO: Get user from context (set by middleware)
	// TODO: Query Convex for full user details

	w.WriteHeader(http.StatusNotImplemented)
}

// Helper functions

type lineTokenResponse struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"`
	Scope        string `json:"scope"`
	IDToken      string `json:"id_token"`
}

type lineProfile struct {
	UserID      string `json:"userId"`
	DisplayName string `json:"displayName"`
	PictureURL  string `json:"pictureUrl"`
	Email       string `json:"email"`
}

func (s *Service) exchangeLINECode(code string) (*lineTokenResponse, error) {
	data := url.Values{}
	data.Set("grant_type", "authorization_code")
	data.Set("code", code)
	data.Set("redirect_uri", s.lineCallbackURL)
	data.Set("client_id", s.lineChannelID)
	data.Set("client_secret", s.lineChannelSecret)

	req, err := http.NewRequest("POST", "https://api.line.me/oauth2/v2.1/token", strings.NewReader(data.Encode()))
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("LINE token exchange failed (status %d): %s", resp.StatusCode, string(body))
	}

	var tokenResp lineTokenResponse
	if err := json.NewDecoder(resp.Body).Decode(&tokenResp); err != nil {
		return nil, err
	}

	return &tokenResp, nil
}

func (s *Service) getLINEProfile(accessToken string) (*lineProfile, error) {
	req, err := http.NewRequest("GET", "https://api.line.me/v2/profile", nil)
	if err != nil {
		return nil, err
	}

	req.Header.Set("Authorization", "Bearer "+accessToken)

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("LINE profile fetch failed (status %d): %s", resp.StatusCode, string(body))
	}

	var profile lineProfile
	if err := json.NewDecoder(resp.Body).Decode(&profile); err != nil {
		return nil, err
	}

	return &profile, nil
}

func generateRandomState() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		// Fallback to timestamp-based state if random fails
		return "state_" + fmt.Sprint(time.Now().Unix())
	}
	return base64.URLEncoding.EncodeToString(b)
}

package convex

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

// Client is an HTTP client for Convex mutations
type Client struct {
	baseURL   string
	deployKey string
	httpClient *http.Client
}

// NewClient creates a new Convex HTTP client
func NewClient() *Client {
	return &Client{
		baseURL:   os.Getenv("CONVEX_URL"),
		deployKey: os.Getenv("CONVEX_DEPLOY_KEY"),
		httpClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

// Mutation calls a Convex mutation via HTTP
func (c *Client) Mutation(functionPath string, args interface{}) (json.RawMessage, error) {
	url := fmt.Sprintf("%s/api/mutation/%s", c.baseURL, functionPath)

	jsonData, err := json.Marshal(args)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal args: %w", err)
	}

	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Convex "+c.deployKey)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("convex mutation failed (status %d): %s", resp.StatusCode, string(body))
	}

	var result struct {
		Status string          `json:"status"`
		Value  json.RawMessage `json:"value"`
		Error  string          `json:"error,omitempty"`
	}

	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("failed to parse response: %w", err)
	}

	if result.Status == "error" {
		return nil, fmt.Errorf("convex error: %s", result.Error)
	}

	return result.Value, nil
}

// Query calls a Convex query via HTTP
func (c *Client) Query(functionPath string, args interface{}) (json.RawMessage, error) {
	url := fmt.Sprintf("%s/api/query/%s", c.baseURL, functionPath)

	jsonData, err := json.Marshal(args)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal args: %w", err)
	}

	req, err := http.NewRequest("POST", url, bytes.NewBuffer(jsonData))
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Convex "+c.deployKey)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed: %w", err)
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("convex query failed (status %d): %s", resp.StatusCode, string(body))
	}

	var result struct {
		Status string          `json:"status"`
		Value  json.RawMessage `json:"value"`
		Error  string          `json:"error,omitempty"`
	}

	if err := json.Unmarshal(body, &result); err != nil {
		return nil, fmt.Errorf("failed to parse response: %w", err)
	}

	if result.Status == "error" {
		return nil, fmt.Errorf("convex error: %s", result.Error)
	}

	return result.Value, nil
}

// CreateOwner calls the users.createOwner Convex mutation
func (c *Client) CreateOwner(lineID, displayName, email, pictureURL string) (string, error) {
	args := map[string]interface{}{
		"lineId":      lineID,
		"displayName": displayName,
		"email":       email,
		"pictureUrl":  pictureURL,
	}

	result, err := c.Mutation("users/createOwner", args)
	if err != nil {
		return "", err
	}

	var userID string
	if err := json.Unmarshal(result, &userID); err != nil {
		return "", fmt.Errorf("failed to parse user ID: %w", err)
	}

	return userID, nil
}

// CreateBuyer calls the users.createBuyer Convex mutation
func (c *Client) CreateBuyer(email, stripeCustomerID, language string) (string, error) {
	args := map[string]interface{}{
		"email":            email,
		"stripeCustomerId": stripeCustomerID,
		"language":         language,
	}

	result, err := c.Mutation("users/createBuyer", args)
	if err != nil {
		return "", err
	}

	var userID string
	if err := json.Unmarshal(result, &userID); err != nil {
		return "", fmt.Errorf("failed to parse user ID: %w", err)
	}

	return userID, nil
}

// GetUserByLineID queries a user by LINE ID
func (c *Client) GetUserByLineID(lineID string) (json.RawMessage, error) {
	args := map[string]interface{}{
		"lineId": lineID,
	}

	return c.Query("users/getUserByLineId", args)
}

// GetUserByEmail queries a user by email
func (c *Client) GetUserByEmail(email string) (json.RawMessage, error) {
	args := map[string]interface{}{
		"email": email,
	}

	return c.Query("users/getUserByEmail", args)
}

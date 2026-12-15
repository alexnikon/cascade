//go:build !linux

package gateway

import (
	"context"
	"errors"
	"net"
)

func gatewayHTTPDialer(_ context.Context, _ Gateway) (func(context.Context, string, string) (net.Conn, error), func(), error) {
	return nil, nil, errors.New("gateway HTTP routing requires Linux")
}

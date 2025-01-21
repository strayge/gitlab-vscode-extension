#!/bin/bash

# if IS_PRERELEASE is true or --prerelease flag is provided, we generate a pre-release
if [ "${IS_PRERELEASE}" == "true" ] || [ "$1" = "--prerelease" ]; then
  echo "IS_PRERELEASE=true" && echo "Preparing pre-release"
  npm run package -- --pre-release
else
  echo "IS_PRERELEASE=false" && echo "Preparing main release"
  npm run package
fi
